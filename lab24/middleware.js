const jwt = require('jsonwebtoken');
const Joi = require('joi');

async function errorMiddleware(ctx, next) {
  try {
    await next();
  } catch (err) {
    ctx.status = err.status || (err.code === 11000 ? 409 : 500);
    ctx.body = {
      error: err.message || 'Internal server error',
      ...(err.details ? { details: err.details } : {}),
      status: ctx.status
    };
    if (ctx.status >= 500) console.error('[ERROR]', err);
  }
}

async function loggerMiddleware(ctx, next) {
  const started = Date.now();
  await next();
  console.log(JSON.stringify({
    method: ctx.method,
    path: ctx.path,
    status: ctx.status,
    durationMs: Date.now() - started
  }));
}

async function groupHeader(ctx, next) {
  await next();
  ctx.set('X-Group', 'BBMO-01-23');
}

async function authMiddleware(ctx, next) {
  const header = ctx.get('Authorization');
  if (!header.startsWith('Bearer ')) ctx.throw(401, 'Unauthorized');
  try {
    ctx.user = jwt.verify(
      header.slice(7),
      process.env.JWT_ACCESS_SECRET || 'dev_access_secret'
    );
  } catch {
    ctx.throw(401, 'Invalid or expired token');
  }
  await next();
}

function requireRole(...roles) {
  return async (ctx, next) => {
    if (!ctx.user || !roles.includes(ctx.user.role)) {
      ctx.throw(403, 'Forbidden: insufficient role');
    }
    await next();
  };
}

const querySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  sort: Joi.string().valid('name', '-name', 'age', '-age', 'created_at', '-created_at'),
  group_name: Joi.string().pattern(/^ББМО-\d{2}-\d{2}$/),
  course: Joi.number().integer().min(1).max(4),
  age_min: Joi.number().integer().min(16).max(100),
  age_max: Joi.number().integer().min(16).max(100)
});

module.exports = {
  errorMiddleware,
  loggerMiddleware,
  groupHeader,
  authMiddleware,
  requireRole,
  querySchema
};
