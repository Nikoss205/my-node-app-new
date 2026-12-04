import { validateStudent } from '../models/student-model.js';

export class StudentController {
  constructor(service, dao) {
    this.service = service;
    this.dao = dao;
  }

  list = async (ctx) => {
    ctx.body = await this.service.list(ctx.query);
  };

  get = async (ctx) => {
    const student = await this.dao.findById(ctx.params.id);
    if (!student) ctx.throw(404, 'Студент не найден');
    ctx.body = student;
  };

  create = async (ctx) => {
    const check = validateStudent(ctx.request.body);
    if (!check.valid) ctx.throw(400, check.errors.join('; '));
    ctx.status = 201;
    ctx.body = await this.dao.create(ctx.request.body);
    this.service.invalidate();
  };

  update = async (ctx) => {
    const check = validateStudent(ctx.request.body, { partial: true });
    if (!check.valid) ctx.throw(400, check.errors.join('; '));
    const student = await this.dao.update(ctx.params.id, ctx.request.body);
    if (!student) ctx.throw(404, 'Студент не найден или указан некорректный ID');
    this.service.invalidate();
    ctx.body = student;
  };

  remove = async (ctx) => {
    const deleted = await this.dao.delete(ctx.params.id);
    if (!deleted) ctx.throw(404, 'Студент не найден или указан некорректный ID');
    this.service.invalidate();
    ctx.body = { deleted: true };
  };

  stats = async (ctx) => {
    ctx.body = await this.service.stats();
  };

  search = async (ctx) => {
    ctx.body = { found: (await this.dao.search(ctx.query.q || '')).length, data: await this.dao.search(ctx.query.q || '') };
  };

  batch = async (ctx) => {
    const array = ctx.request.body;
    if (!Array.isArray(array) || array.length === 0) ctx.throw(400, 'Ожидается непустой JSON-массив');
    if (array.length > 500) ctx.throw(400, 'За один запрос разрешено не более 500 документов');
    for (const item of array) {
      const check = validateStudent(item);
      if (!check.valid) ctx.throw(400, check.errors.join('; '));
    }
    ctx.body = await this.dao.batchCreate(array);
    this.service.invalidate();
  };
}
