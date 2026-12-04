import 'dotenv/config';
import { MongoClient } from 'mongodb';

const client = new MongoClient(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017');
const dbName = process.env.MONGODB_DB || 'bbmo_01_23';

async function main() {
  await client.connect();
  const db = client.db(dbName);
  const students = db.collection('students');

  console.log('=== Коллекция students (группа 401) ===');
  await students.createIndex({ group_name: 1 });

  console.log('\n--- INSERT ---');
  const one = await students.insertOne({
    name: 'Никита Шикель',
    group_name: '401',
    course: 2,
    grade: 4.7,
    email: 'nikita.shikel.lab23@example.com',
    created_at: new Date()
  });
  console.log(`✔ insertOne insertedId=${one.insertedId}`);

  const many = await students.insertMany([
    { name: 'Анна Смирнова', group_name: '401', course: 2, grade: 4.5, email: 'anna.sm@example.com', created_at: new Date() },
    { name: 'Олег Петров', group_name: '401', course: 2, grade: 4.2, email: 'oleg.petrov@example.com', created_at: new Date() },
    { name: 'Мария Иванова', group_name: '401', course: 3, grade: 3.8, email: 'maria.ivanova@example.com', created_at: new Date() }
  ]);
  console.log(`✔ insertMany insertedCount=${many.insertedCount}`);
  console.log('insertedIds:', many.insertedIds);

  console.log('\n--- SELECT ---');
  const all = await students.find({}).limit(20).toArray();
  console.log(`Все документы (показано до 20): ${all.length}`);
  all.forEach((doc) => console.log({ name: doc.name, group_name: doc.group_name, grade: doc.grade }));

  const byGroup = await students.find({ group_name: '401' }).toArray();
  console.log(`\nС фильтром group_name=401: ${byGroup.length}`);
  byGroup.forEach((doc) => console.log({ name: doc.name, grade: doc.grade }));

  console.log('\nСортировка по grade DESC:');
  const sorted = await students.find({ group_name: '401' }).sort({ grade: -1 }).limit(10).toArray();
  sorted.forEach((doc) => console.log({ name: doc.name, grade: doc.grade }));

  console.log('\nПагинация limit(10).skip(0):');
  const page = await students.find({ group_name: '401' }).sort({ name: 1 }).limit(10).skip(0).toArray();
  console.log(`Получено: ${page.length}`);

  const found = await students.findOne({ _id: one.insertedId });
  console.log('\nfindOne:', found ? { name: found.name, grade: found.grade } : null);

  console.log('\n--- UPDATE ---');
  const updateOne = await students.updateOne(
    { _id: one.insertedId },
    { $set: { grade: 4.9 }, $inc: { course: 1 }, $unset: { temporary_field: '' } }
  );
  console.log(`✔ updateOne matchedCount=${updateOne.matchedCount}, modifiedCount=${updateOne.modifiedCount}`);

  const updateMany = await students.updateMany(
    { group_name: '401' },
    { $set: { updated_at: new Date() }, $inc: { course: 0 } }
  );
  console.log(`✔ updateMany matchedCount=${updateMany.matchedCount}, modifiedCount=${updateMany.modifiedCount}`);

  const pushDemo = await students.updateOne(
    { _id: one.insertedId },
    { $push: { notes: 'Выполнена лабораторная работа №23' } }
  );
  console.log(`✔ $push modifiedCount=${pushDemo.modifiedCount}`);

  console.log('\n--- DELETE ---');
  const deleteOne = await students.deleteOne({ _id: many.insertedIds[2] });
  console.log(`✔ deleteOne deletedCount=${deleteOne.deletedCount}`);

  const deleteMany = await students.deleteMany({
    email: { $in: ['anna.sm@example.com', 'oleg.petrov@example.com'] }
  });
  console.log(`✔ deleteMany deletedCount=${deleteMany.deletedCount}`);

  console.log('\n--- ПРОЕКЦИЯ ---');
  const projected = await students.find(
    { group_name: '401' },
    { projection: { name: 1, grade: 1, _id: 0 } }
  ).limit(10).toArray();
  projected.forEach((doc) => console.log(doc));
  console.log('\n✔ CRUD-демонстрация завершена');
}

main()
  .catch((error) => { console.error('Ошибка CRUD:', error); process.exitCode = 1; })
  .finally(() => client.close());
