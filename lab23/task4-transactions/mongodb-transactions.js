import 'dotenv/config';
import { MongoClient } from 'mongodb';

const client = new MongoClient(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017');
const dbName = process.env.MONGODB_DB || 'bbmo_01_23';

async function runTransactionDemo(db) {
  const students = db.collection('students');
  const session = client.startSession();
  try {
    console.log('\n=== ТРАНЗАКЦИЯ (УСПЕХ) ===');
    session.startTransaction();
    console.log('[BEGIN] Транзакция начата');

    const stamp = Date.now();
    await students.insertOne({
      name: 'Транзакционный студент Иван',
      group_name: '401',
      course: 2,
      grade: 4.4,
      email: `tx-ivan-${stamp}@example.test`,
      created_at: new Date()
    }, { session });
    console.log('[INSERT] Студент 1 добавлен');

    const second = await students.insertOne({
      name: 'Транзакционная студентка Мария',
      group_name: '401',
      course: 2,
      grade: 4.6,
      email: `tx-maria-${stamp}@example.test`,
      created_at: new Date()
    }, { session });
    console.log('[INSERT] Студент 2 добавлен');

    await students.updateOne({ _id: second.insertedId }, { $set: { grade: 4.9 } }, { session });
    console.log('[UPDATE] Оценка второго студента изменена');
    await session.commitTransaction();
    console.log('[COMMIT] Транзакция зафиксирована');
  } catch (error) {
    await session.abortTransaction().catch(() => {});
    console.error('[ERROR] Транзакция отменена:', error.message);
  } finally {
    await session.endSession();
  }

  console.log('\n=== ТРАНЗАКЦИЯ (ОТКАТ ПРИ ДУБЛИКАТЕ) ===');
  const duplicateEmail = `duplicate-${Date.now()}@example.test`;
  await students.createIndex({ email: 1 }, {
    unique: true,
    name: 'email_unique',
    partialFilterExpression: { email: { $type: 'string' } }
  });

  const rollbackSession = client.startSession();
  try {
    rollbackSession.startTransaction();
    console.log('[BEGIN] Транзакция начата');
    await students.insertOne({
      name: 'Временный студент для отката',
      group_name: '401',
      course: 2,
      grade: 3.9,
      email: duplicateEmail
    }, { session: rollbackSession });
    console.log('[INSERT] Первый документ добавлен в транзакции');

    await students.insertOne({
      name: 'Дубликат для отката',
      group_name: '401',
      course: 2,
      grade: 3.5,
      email: duplicateEmail
    }, { session: rollbackSession });
    await rollbackSession.commitTransaction();
  } catch (error) {
    await rollbackSession.abortTransaction().catch(() => {});
    console.log(`[ABORT] Ожидаемая ошибка, транзакция отменена: ${error.codeName || error.message}`);
  } finally {
    await rollbackSession.endSession();
  }

  const afterRollback = await students.countDocuments({ email: duplicateEmail });
  console.log(`Проверка после отката: документов с email=${duplicateEmail}: ${afterRollback}`);
  console.log(afterRollback === 0 ? '✔ Данные транзакции не сохранены' : '⚠ Проверьте результат транзакции');
}

async function runChangeStream(db) {
  const students = db.collection('students');
  console.log('\n=== CHANGE STREAMS ===');
  const stream = students.watch([], { fullDocument: 'updateLookup' });
  console.log('[WATCH] Отслеживание students запущено на 15 секунд');

  const demoEmail = `change-stream-${Date.now()}@example.test`;
  const timer = setTimeout(async () => {
    try {
      const inserted = await students.insertOne({
        name: 'Студент Change Stream',
        group_name: '401',
        course: 2,
        grade: 4.0,
        email: demoEmail
      });
      await students.updateOne({ _id: inserted.insertedId }, { $set: { grade: 5.0 } });
      await students.deleteOne({ _id: inserted.insertedId });
    } catch (error) {
      console.error('[DEMO] Ошибка генерации событий:', error.message);
    }
  }, 1000);

  const endAt = Date.now() + Number(process.env.STREAM_DEMO_MS || 15000);
  try {
    while (Date.now() < endAt) {
      const remaining = Math.max(1, endAt - Date.now());
      const change = await Promise.race([
        stream.tryNext(),
        new Promise((resolve) => setTimeout(() => resolve(null), Math.min(remaining, 1000)))
      ]);
      if (!change) continue;
      console.log(`[CHANGE] ${change.operationType}:`, {
        documentKey: change.documentKey,
        fullDocument: change.fullDocument || undefined,
        updateDescription: change.updateDescription || undefined
      });
    }
  } finally {
    clearTimeout(timer);
    await stream.close();
    console.log('[WATCH] Stream закрыт');
  }
}

async function main() {
  await client.connect();
  const db = client.db(dbName);
  const hello = await db.admin().command({ hello: 1 });
  if (!hello.setName) {
    throw new Error('MongoDB не запущена как replica set. Запустите mongod с --replSet rs0 и выполните rs.initiate().');
  }

  console.log('=== REPLICA SET ===');
  console.log(`✔ Replica Set: ${hello.setName}`);
  console.log(`✔ Primary: ${hello.primary || 'определяется'}`);
  console.log(`✔ Узел: ${hello.me || 'localhost'}`);
  const status = await db.admin().command({ replSetGetStatus: 1 });
  console.log('Состояние узлов:', status.members.map((member) => ({
    name: member.name,
    state: member.stateStr
  })));

  await runTransactionDemo(db);
  await runChangeStream(db);

  console.log('\n=== READ PREFERENCE ===');
  for (const preference of ['primary', 'primaryPreferred', 'secondaryPreferred', 'nearest']) {
    try {
      const started = performance.now();
      await db.collection('students').findOne({}, { readPreference: preference });
      console.log(`${preference}: ${(performance.now() - started).toFixed(2)} мс`);
    } catch (error) {
      console.log(`${preference}: недоступно — ${error.message}`);
    }
  }
}

main()
  .catch((error) => { console.error('Ошибка задания 4:', error.message); process.exitCode = 1; })
  .finally(() => client.close());
