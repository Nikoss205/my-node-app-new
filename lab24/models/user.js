const { ObjectId } = require('mongodb');
const { getDB } = require('../db');

class User {
  static collection() { return getDB().collection('users'); }
  static validate(data) {
    const Joi = require('joi');
    const schema = Joi.object({
      name: Joi.string().min(2).max(100).required(),
      email: Joi.string().email().required(),
      group_name: Joi.string().pattern(/^\u0411\u0411\u041C\u041E-\d{2}-\d{2}$/).required(),
      age: Joi.number().integer().min(16).max(100).required(),
      course: Joi.number().integer().min(1).max(4).optional(),
      password: Joi.string().min(6).optional(),
      role: Joi.string().valid('user','admin','moderator').default('user')
    });
    const { error, value } = schema.validate(data, { abortEarly: false, stripUnknown: true });
    if (error) {
      const e = new Error('Validation failed');
      e.status = 400; e.details = error.details.map(x => ({ field: x.path.join('.'), message: x.message }));
      throw e;
    }
    return value;
  }
  static async findAll(filter = {}, options = {}) {
    return this.collection().find(filter, { projection: options.projection })
      .sort(options.sort || { name: 1 }).skip(options.skip || 0).limit(options.limit || 100).toArray();
  }
  static async findById(id) {
    if (!ObjectId.isValid(id)) return null;
    return this.collection().findOne({ _id: new ObjectId(id) });
  }
  static async findByEmail(email) { return this.collection().findOne({ email }); }
  static async create(data) {
    const value = this.validate(data);
    const result = await this.collection().insertOne({ ...value, created_at: new Date(), updated_at: new Date() });
    return this.findById(result.insertedId.toString());
  }
  static async update(id, data) {
    if (!ObjectId.isValid(id)) return null;
    const allowed = {};
    for (const key of ['name','email','group_name','age','course']) if (data[key] !== undefined) allowed[key] = data[key];
    const schema = require('joi').object({
      name: require('joi').string().min(2).max(100),
      email: require('joi').string().email(),
      group_name: require('joi').string().pattern(/^\u0411\u0411\u041C\u041E-\d{2}-\d{2}$/),
      age: require('joi').number().integer().min(16).max(100),
      course: require('joi').number().integer().min(1).max(4)
    }).min(1);
    const { error, value } = schema.validate(allowed, { abortEarly: false });
    if (error) { const e = new Error('Validation failed'); e.status=400; e.details=error.details.map(x=>({field:x.path.join('.'),message:x.message})); throw e; }
    const result = await this.collection().findOneAndUpdate(
      { _id: new ObjectId(id) }, { $set: { ...value, updated_at: new Date() } }, { returnDocument: 'after' });
    return result;
  }
  static async delete(id) {
    if (!ObjectId.isValid(id)) return false;
    const result = await this.collection().deleteOne({ _id: new ObjectId(id) });
    return result.deletedCount > 0;
  }
}
module.exports = User;

