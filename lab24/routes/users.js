const Router = require('@koa/router');
const c = require('../controllers/userController');
const { authMiddleware, requireRole, querySchema } = require('../middleware');
const router = new Router({ prefix: '/api' });

router.get('/users', async (ctx,next) => {
  const Joi=require('joi'); const {error,value}=querySchema.validate(ctx.query,{convert:true});
  if(error){ctx.throw(400,'Validation failed: '+error.details.map(x=>x.message).join('; '));}
  ctx.query=value; await next();
}, c.list);
router.get('/users/search', c.search);
router.get('/users/stats', c.stats);
router.get('/users/export', c.exportCSV);
router.get('/users/:id', c.get);
router.post('/users', c.create);
router.put('/users/:id', authMiddleware, c.update);
router.delete('/users/:id', authMiddleware, c.remove);
router.post('/auth/register', c.register);
router.post('/auth/login', c.login);
router.post('/auth/refresh', c.refresh);
router.post('/auth/logout', c.logout);
router.get('/admin/users', authMiddleware, requireRole('admin'), c.adminUsers);
module.exports=router;

