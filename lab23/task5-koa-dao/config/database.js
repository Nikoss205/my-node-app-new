import { MongoClient } from 'mongodb';

export const client = new MongoClient(
  process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/?replicaSet=rs0',
  { maxPoolSize: 10, serverSelectionTimeoutMS: 5000 }
);

export const dbName = process.env.MONGODB_DB || 'bbmo_01_23';
export let db;

export async function connectDatabase() {
  await client.connect();
  db = client.db(dbName);
  await db.command({ ping: 1 });

  await db.collection('students').createIndex({ group_name: 1 });
  const indexes = await db.collection('students').listIndexes().toArray();
  const existingTextIndex = indexes.find(index =>
    Object.values(index.weights || {}).some(weight => weight > 0)
  );

  if (existingTextIndex) {
    console.log(`[INFO] Используется существующий текстовый индекс: ${existingTextIndex.name}`);
  } else {
    await db.collection('students').createIndex(
      { name: 'text' },
      { name: 'name_text' }
    );
    console.log('[INFO] Создан текстовый индекс name_text');
  }
  await db.collection('students').createIndex(
    { email: 1 },
    { unique: true, name: 'email_unique', partialFilterExpression: { email: { $type: 'string' } } }
  );

  await db.command({
    collMod: 'students',
    validator: {
      $jsonSchema: {
        bsonType: 'object',
        required: ['name', 'group_name', 'course', 'grade'],
        properties: {
          name: { bsonType: 'string', minLength: 2 },
          group_name: { bsonType: 'string' },
          course: { bsonType: ['int', 'long', 'double', 'decimal'], minimum: 1, maximum: 4 },
          grade: { bsonType: ['int', 'long', 'double', 'decimal'], minimum: 0, maximum: 10 },
          email: { bsonType: 'string' }
        }
      }
    },
    validationLevel: 'moderate',
    validationAction: 'error'
  }).catch(async (error) => {
    // collMod РІРѕР·РІСЂР°С‰Р°РµС‚ NamespaceNotFound РґР»СЏ РµС‰С‘ РЅРµ СЃРѕР·РґР°РЅРЅРѕР№ РєРѕР»Р»РµРєС†РёРё.
    if (error.codeName !== 'NamespaceNotFound') throw error;
    await db.createCollection('students', {
      validator: {
        $jsonSchema: {
          bsonType: 'object',
          required: ['name', 'group_name', 'course', 'grade'],
          properties: {
            name: { bsonType: 'string', minLength: 2 },
            group_name: { bsonType: 'string' },
            course: { bsonType: ['int', 'long', 'double', 'decimal'], minimum: 1, maximum: 4 },
            grade: { bsonType: ['int', 'long', 'double', 'decimal'], minimum: 0, maximum: 10 },
            email: { bsonType: 'string' }
          }
        }
      }
    });
  });

  return db;
}

