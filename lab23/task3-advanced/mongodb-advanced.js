import 'dotenv/config';
import { MongoClient } from 'mongodb';

const client = new MongoClient(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017');
const dbName = process.env.MONGODB_DB || 'bbmo_01_23';
const LARGE_COUNT = Number(process.env.LARGE_DATA_COUNT || 1_000_000);

async function ensureLargeCollection(collection) {
  const count = await collection.countDocuments();
  if (count >= LARGE_COUNT) {
    console.log(`Коллекция large_students уже содержит ${count} документов — генерация пропущена`);
    return;
  }

  console.log(`Генерация документов: ${LARGE_COUNT.toLocaleString('ru-RU')}...`);
  const batchSize = 5000;
  for (let start = count; start < LARGE_COUNT; start += batchSize) {
    const end = Math.min(start + batchSize, LARGE_COUNT);
    const batch = [];
    for (let i = start; i < end; i += 1) {
      batch.push({
        student_no: i + 1,
        name: `Студент ${i + 1}`,
        group_name: `Группа ${String((i % 5) + 1).padStart(2, '0')}`,
        course: (i % 4) + 1,
        grade: Number((3 + ((i * 17) % 20) / 10).toFixed(1)),
        email: `student${i + 1}@example.test`
      });
    }
    await collection.insertMany(batch, { ordered: false });
    if (end % 50000 === 0 || end === LARGE_COUNT) {
      console.log(`Создано: ${end.toLocaleString('ru-RU')}`);
    }
  }
}

async function main() {
  await client.connect();
  const db = client.db(dbName);
  const students = db.collection('students');
  const groups = db.collection('groups');
  const large = db.collection('large_students');

  console.log('=== КУРСОРЫ ===');
  const cursor = students.find({}).batchSize(100);
  let cursorCount = 0;
  for await (const doc of cursor) {
    cursorCount += 1;
    if (cursorCount <= 5) console.log({ name: doc.name, grade: doc.grade });
  }
  await cursor.close();
  console.log(`Итерация for await: обработано ${cursorCount} документов`);

  const oneByOne = students.find({}).limit(3);
  console.log('cursor.next():');
  for (let i = 0; i < 3; i += 1) {
    const doc = await oneByOne.next();
    if (!doc) break;
    console.log({ name: doc.name, grade: doc.grade });
  }
  await oneByOne.close();

  console.log('\n=== АГРЕГАЦИИ ===');
  const averageByGroup = await students.aggregate([
    { $match: { grade: { $type: 'number' } } },
    { $group: { _id: '$group_name', averageGrade: { $avg: '$grade' }, total: { $sum: 1 } } },
    { $sort: { averageGrade: -1 } }
  ]).toArray();
  console.log('Средний балл по группам:', averageByGroup);

  const countByCourse = await students.aggregate([
    { $group: { _id: '$course', count: { $sum: 1 } } },
    { $sort: { _id: 1 } }
  ]).toArray();
  console.log('Количество студентов по курсам:', countByCourse);

  const top10 = await students.aggregate([
    { $match: { grade: { $type: 'number' } } },
    { $sort: { grade: -1 } },
    { $limit: 10 },
    { $project: { _id: 0, name: 1, group_name: 1, grade: 1 } }
  ]).toArray();
  console.log('Топ-10 студентов:', top10);

  await groups.updateOne(
    { group_name: '401' },
    { $setOnInsert: { group_name: '401', curator: 'Куратор группы 401' } },
    { upsert: true }
  );
  const joined = await students.aggregate([
    { $lookup: { from: 'groups', localField: 'group_name', foreignField: 'group_name', as: 'group_info' } },
    { $project: { name: 1, group_name: 1, group_info: 1 } },
    { $limit: 5 }
  ]).toArray();
  console.log('$lookup с groups:', joined);

  console.log('\n=== ПОТОКОВАЯ ОБРАБОТКА БОЛЬШИХ ДАННЫХ ===');
  await ensureLargeCollection(large);
  const before = process.memoryUsage().heapUsed / 1024 / 1024;
  let processed = 0;
  const largeCursor = large.find({}).batchSize(1000);
  for await (const doc of largeCursor) {
    processed += 1;
    // Имитация обработки каждого документа без накопления массива в памяти.
    if (doc.student_no < 0) console.log(doc);
  }
  await largeCursor.close();
  const after = process.memoryUsage().heapUsed / 1024 / 1024;
  console.log(`Обработано через курсор: ${processed.toLocaleString('ru-RU')}`);
  console.log(`Heap до: ${before.toFixed(1)} МБ; после: ${after.toFixed(1)} МБ`);

  console.log('\nСравнение с toArray():');
  console.log('toArray() загружает все документы в память; для большой коллекции это может вызвать резкий рост heap или OOM.');
  console.log('Для безопасной демонстрации используйте ограниченную выборку:');
  const sample = await large.find({}).limit(1000).toArray();
  console.log(`toArray() на ограниченной выборке: ${sample.length} документов`);

  console.log('\n=== ИНДЕКСЫ ===');
  console.log('Обычный индекс:', await students.createIndex({ group_name: 1 }));
  console.log('Составной индекс:', await students.createIndex({ group_name: 1, grade: -1 }));
  console.log('Уникальный индекс email:', await students.createIndex(
    { email: 1 },
    { unique: true, name: 'email_unique', partialFilterExpression: { email: { $type: 'string' } } }
  ));

  await students.createIndex({ name: 'text' }, { name: 'name_text' });
  const withoutIndex = await students.find({ group_name: '401' }).hint({ $natural: 1 }).explain('executionStats');
  const withIndex = await students.find({ group_name: '401' }).hint({ group_name: 1 }).explain('executionStats');
  console.log('explain без индекса:', {
    executionTimeMillis: withoutIndex.executionStats.executionTimeMillis,
    totalDocsExamined: withoutIndex.executionStats.totalDocsExamined
  });
  console.log('explain с индексом:', {
    executionTimeMillis: withIndex.executionStats.executionTimeMillis,
    totalDocsExamined: withIndex.executionStats.totalDocsExamined
  });

  console.log('\n=== ТЕКСТОВЫЙ ПОИСК ===');
  const search = await students.find(
    { $text: { $search: 'Никита' } },
    { projection: { name: 1, score: { $meta: 'textScore' } } }
  ).sort({ score: { $meta: 'textScore' } }).limit(10).toArray();
  console.log(`Найдено: ${search.length}`);
  console.log(search);
}

main()
  .catch((error) => { console.error('Ошибка расширенного задания:', error); process.exitCode = 1; })
  .finally(() => client.close());
