const { MongoClient } = require('mongodb');
const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
const dbName = process.env.DB_NAME || 'bbmo_01_23';
let client;
let database;

async function connectDB() {
  if (database) return database;
  client = new MongoClient(uri);
  await client.connect();
  database = client.db(dbName);
  await database.collection('users').createIndex({ email: 1 }, { unique: true });
  await database.collection('users').createIndex({ name: 'text', email: 'text' });
  console.log('[INFO] MongoDB подключена:', dbName);
  return database;
}
function getDB() {
  if (!database) throw new Error('MongoDB ещё не подключена');
  return database;
}
async function closeDB() {
  if (client) await client.close();
  client = undefined; database = undefined;
}
module.exports = { connectDB, getDB, closeDB };
