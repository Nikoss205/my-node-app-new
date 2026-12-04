import Router from '@koa/router';

export function createStudentRouter(controller) {
  const router = new Router({ prefix: '/api' });

  router.get('/students/stats', controller.stats);
  router.get('/students/search', controller.search);
  router.post('/students/batch', controller.batch);
  router.get('/students', controller.list);
  router.get('/students/:id', controller.get);
  router.post('/students', controller.create);
  router.put('/students/:id', controller.update);
  router.delete('/students/:id', controller.remove);

  return router;
}
