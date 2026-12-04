const User = require('../models/user');
const bcrypt = require('bcryptjs');

class UserService {
  static async list(query = {}) {
    const page = Number(query.page || 1), limit = Number(query.limit || 10);
    if (!Number.isInteger(page) || page < 1) throw Object.assign(new Error('page должен быть больше 0'), { status: 400 });
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw Object.assign(new Error('limit должен быть от 1 до 100'), { status: 400 });
    const filter = {};
    if (query.group_name) filter.group_name = query.group_name;
    if (query.course) filter.course = Number(query.course);
    if (query.age_min || query.age_max) {
      filter.age = {};
      if (query.age_min) filter.age.$gte = Number(query.age_min);
      if (query.age_max) filter.age.$lte = Number(query.age_max);
    }
    const allowed = ['name','age','created_at'];
    const sortRaw = query.sort || 'name';
    const field = sortRaw.replace(/^-/, '');
    if (!allowed.includes(field)) throw Object.assign(new Error('Недопустимое поле сортировки'), { status: 400 });
    const sort = { [field]: sortRaw.startsWith('-') ? -1 : 1 };
    const total = await User.collection().countDocuments(filter);
    const data = await User.findAll(filter, { sort, skip: (page-1)*limit, limit });
    return { data, pagination: { total, page, limit, pages: Math.ceil(total/limit) } };
  }
  static async create(data) {
    if (await User.findByEmail(data.email)) throw Object.assign(new Error('Email already exists'), { status: 409 });
    if (data.password) data.password = await bcrypt.hash(data.password, 10);
    console.log('[SERVICE] Создание пользователя:', data.email);
    const user = await User.create(data);
    console.log('[SERVICE] Имитация отправки email:', data.email);
    return user;
  }
  static async update(id, data) {
    if (data.email) {
      const existing = await User.findByEmail(data.email);
      if (existing && existing._id.toString() !== id) throw Object.assign(new Error('Email already exists'), { status: 409 });
    }
    return User.update(id, data);
  }
  static async remove(id) { return User.delete(id); }
  static async search(q) {
    if (!q) return [];
    return User.collection().find({ $text: { $search: q } }, { projection: { score: { $meta: 'textScore' } } })
      .sort({ score: { $meta: 'textScore' } }).limit(50).toArray();
  }
  static async stats() {
    const [total, average, groups, courses] = await Promise.all([
      User.collection().countDocuments(),
      User.collection().aggregate([{ $group: { _id: null, value: { $avg: '$age' } } }]).toArray(),
      User.collection().aggregate([{ $group: { _id: '$group_name', count: { $sum: 1 } } }]).toArray(),
      User.collection().aggregate([{ $group: { _id: '$course', count: { $sum: 1 } } }]).toArray()
    ]);
    return { total, averageAge: average[0]?.value || 0,
      byGroup: Object.fromEntries(groups.map(x => [x._id, x.count])),
      byCourse: Object.fromEntries(courses.map(x => [String(x._id), x.count])) };
  }
  static async exportCSV() {
    const rows = await User.findAll({}, { limit: 10000 });
    const escape = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    return ['name,email,group_name,age,course', ...rows.map(u => [u.name,u.email,u.group_name,u.age,u.course].map(escape).join(','))].join('\n');
  }
}
module.exports = UserService;
