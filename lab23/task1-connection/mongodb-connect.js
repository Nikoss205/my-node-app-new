import 'dotenv/config';
import { MongoClient } from 'mongodb';

const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
const dbName = process.env.MONGODB_DB || 'bbmo_01_23';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  console.log('=== Подключение к MongoDB через MongoClient ===');
  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 5000,
    heartbeatFrequencyMS: 5000,
    retryReads: true,
    retryWrites: true
  });

  client.on('serverHeartbeatSucceeded', (event) => {
    console.log(`[HEARTBEAT] Успешно: ${new Date().toISOString()}`);
  });
  client.on('serverHeartbeatFailed', (event) => {
    console.error(`[HEARTBEAT] Ошибка: ${event.failure?.message || 'нет связи с сервером'}`);
  });

  try {
    await client.connect();
    const db = client.db(dbName);
    await db.command({ ping: 1 });
    console.log('✔ Подключение установлено');
    console.log(`База данных: ${dbName}`);

    const build = await db.admin().command({ buildInfo: 1 });
    console.log(`Версия MongoDB: ${build.version}`);

    const databases = await db.admin().listDatabases();
    console.log('\n=== Список баз данных ===');
    databases.databases.forEach((item) => console.log(` - ${item.name}`));

    const collections = await db.listCollections({}, { nameOnly: true }).toArray();
    console.log(`\n=== Коллекции в ${dbName} ===`);
    if (collections.length === 0) console.log(' (пусто — база создаётся лениво)');
    else collections.forEach((item) => console.log(` - ${item.name}`));

    console.log('\n=== Heartbeat / периодическая проверка ===');
    for (let i = 1; i <= 3; i += 1) {
      await db.command({ ping: 1 });
      console.log(`[HEARTBEAT ${i}] Соединение доступно: ${new Date().toISOString()}`);
      if (i < 3) await sleep(2000);
    }
    console.log('✔ Соединение стабильно');
  } catch (error) {
    console.error(`✖ Ошибка подключения/запроса: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await client.close().catch(() => {});
    console.log('\n✖ Соединение закрыто');
  }

  console.log('\n=== Демонстрация неверного URI ===');
  const badClient = new MongoClient('mongodb://127.0.0.1:1', {
    serverSelectionTimeoutMS: 2000
  });
  try {
    await badClient.connect();
    console.log('Неожиданно удалось подключиться');
  } catch (error) {
    console.log(`✔ Ожидаемая ошибка подключения: ${error.message}`);
  } finally {
    await badClient.close().catch(() => {});
  }
}

main();
