import { ObjectId } from 'mongodb';

export class StudentDAO {
  constructor(db) {
    this.collection = db.collection('students');
    this.groups = db.collection('groups');
  }

  async create(data) {
    const doc = { ...data, created_at: new Date() };
    const result = await this.collection.insertOne(doc);
    return this.findById(result.insertedId.toString());
  }

  async findById(id) {
    if (!ObjectId.isValid(id)) return null;
    return this.collection.findOne({ _id: new ObjectId(id) });
  }

  async findAll(options = {}) {
    const limit = Math.min(Math.max(Number(options.limit) || 10, 1), 100);
    const offset = Math.max(Number(options.offset) || 0, 0);
    const filter = {};
    if (options.group_name) filter.group_name = options.group_name;
    if (options.course) filter.course = Number(options.course);

    const sortField = ['name', 'grade', 'course', 'created_at'].includes(options.sort)
      ? options.sort : 'created_at';
    const direction = options.order === 'asc' ? 1 : -1;

    const [data, total] = await Promise.all([
      this.collection.find(filter).sort({ [sortField]: direction }).skip(offset).limit(limit).toArray(),
      this.collection.countDocuments(filter)
    ]);
    return { data, pagination: { total, limit, offset } };
  }

  async update(id, data) {
    if (!ObjectId.isValid(id)) return null;
    const result = await this.collection.updateOne(
      { _id: new ObjectId(id) },
      { $set: { ...data, updated_at: new Date() } }
    );
    if (!result.matchedCount) return null;
    return this.findById(id);
  }

  async delete(id) {
    if (!ObjectId.isValid(id)) return false;
    const result = await this.collection.deleteOne({ _id: new ObjectId(id) });
    return result.deletedCount === 1;
  }

  async search(query) {
    if (!query || !query.trim()) return [];
    return this.collection.find(
      { $text: { $search: query } },
      { projection: { name: 1, group_name: 1, grade: 1, score: { $meta: 'textScore' } } }
    ).sort({ score: { $meta: 'textScore' } }).limit(50).toArray();
  }

  async getStats() {
    const [total, average, byGroup] = await Promise.all([
      this.collection.countDocuments(),
      this.collection.aggregate([
        { $group: { _id: null, averageGrade: { $avg: '$grade' } } }
      ]).toArray(),
      this.collection.aggregate([
        { $group: { _id: '$group_name', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ]).toArray()
    ]);
    return {
      total,
      averageGrade: Number((average[0]?.averageGrade || 0).toFixed(2)),
      byGroup: Object.fromEntries(byGroup.map((item) => [item._id, item.count]))
    };
  }

  async batchCreate(array) {
    const session = this.collection.client.startSession();
    try {
      let inserted = 0;
      await session.withTransaction(async () => {
        const result = await this.collection.insertMany(
          array.map((item) => ({ ...item, created_at: new Date() })),
          { session }
        );
        inserted = result.insertedCount;
      });
      return { inserted, transaction: 'committed' };
    } finally {
      await session.endSession();
    }
  }
}
