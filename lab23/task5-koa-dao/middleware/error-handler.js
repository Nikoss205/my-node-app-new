export async function errorHandler(ctx, next) {
  try {
    await next();
  } catch (error) {
    const duplicate = error.code === 11000;
    ctx.status = duplicate ? 409 : (error.status || 500);
    ctx.body = {
      error: duplicate ? 'Документ с таким email уже существует' : error.message,
      ...(process.env.NODE_ENV === 'development' ? { stack: error.stack } : {})
    };
    ctx.app.emit('error', error, ctx);
  }
}
