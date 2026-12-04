/**
 * Задание 1 — Базовый уровень
 * Одиночное соединение и пул соединений с MySQL
 */

require('dotenv').config();
const mysql = require('mysql2/promise');

// ─── Конфиг из .env ───────────────────────────────────────────────────────────
const dbConfig = {
  host:     process.env.DB_HOST     || 'localhost',
  port:     parseInt(process.env.DB_PORT) || 3306,
  user:     process.env.DB_USER     || 'student',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME     || 'bbmo_01_23',
};

// ─── Задание 1.2 — Одиночное соединение (createConnection) ───────────────────
async function singleConnection() {
  console.log('\n=== Одиночное соединение ===');
  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);
    console.log('✔ Подключение установлено');

    // Запрашиваем версию, текущую БД и пользователя одним запросом
    const [rows] = await connection.execute(
      'SELECT VERSION() AS version, DATABASE() AS db, USER() AS user'
    );
    const info = rows[0];
    console.log(`Версия MySQL: ${info.version}`);
    console.log(`Текущая БД:  ${info.db}`);
    console.log(`Пользователь: ${info.user}`);
  } catch (err) {
    // ─── Обработка ошибок подключения ────────────────────────────────────────
    if (err.code === 'ECONNREFUSED') {
      console.error(`✖ [ECONNREFUSED] Сервер недоступен: ${dbConfig.host}:${dbConfig.port}`);
    } else if (err.code === 'ER_ACCESS_DENIED_ERROR') {
      console.error(`✖ [ER_ACCESS_DENIED_ERROR] Неверный пароль для пользователя ${dbConfig.user}`);
    } else {
      console.error(`✖ Ошибка: [${err.code}] ${err.message}`);
    }
  } finally {
    if (connection) {
      await connection.end();
      console.log('✖ Соединение закрыто');
    }
  }
}

// ─── Задание 1.3 — Пул соединений (createPool) ───────────────────────────────
async function connectionPool() {
  console.log('\n=== Пул соединений ===');
  const poolLimit = parseInt(process.env.DB_POOL_LIMIT) || 10;

  const pool = mysql.createPool({
    ...dbConfig,
    connectionLimit: poolLimit,
    waitForConnections: true,
    queueLimit: 0,
  });

  console.log(`✔ Пул создан (лимит: ${poolLimit})`);

  try {
    const [rows] = await pool.execute(
      'SELECT VERSION() AS version, DATABASE() AS db'
    );
    const info = rows[0];
    console.log(`Версия MySQL: ${info.version}`);
    console.log(`Текущая БД:  ${info.db}`);

    // Получаем статистику пула
    const poolInfo = pool.pool;
    const total    = poolInfo._allConnections.length;
    const free     = poolInfo._freeConnections.length;
    const queue    = poolInfo._connectionQueue.length;
    console.log(`Соединений в пуле: всего=${total}, свободных=${free}, в очереди=${queue}`);
    console.log('✔ Пул готов к работе');
  } catch (err) {
    if (err.code === 'ECONNREFUSED') {
      console.error(`✖ [ECONNREFUSED] Сервер недоступен: ${dbConfig.host}:${dbConfig.port}`);
    } else if (err.code === 'ER_ACCESS_DENIED_ERROR') {
      console.error(`✖ [ER_ACCESS_DENIED_ERROR] Неверный пароль`);
    } else {
      console.error(`✖ Ошибка: [${err.code}] ${err.message}`);
    }
  } finally {
    await pool.end();
  }
}

// ─── Задание 1.4 — Демонстрация ошибки подключения (неверный пароль) ─────────
async function wrongPasswordDemo() {
  console.log('\n=== Демонстрация ошибки: неверный пароль ===');
  try {
    const conn = await mysql.createConnection({
      ...dbConfig,
      password: 'WRONG_PASSWORD_12345',
    });
    await conn.end();
  } catch (err) {
    if (err.code === 'ER_ACCESS_DENIED_ERROR') {
      console.error(`✖ [ER_ACCESS_DENIED_ERROR] Доступ запрещён: неверный пароль для пользователя "${dbConfig.user}"`);
    } else {
      console.error(`✖ [${err.code}] ${err.message}`);
    }
  }
}

// ─── Запуск ───────────────────────────────────────────────────────────────────
(async () => {
  await singleConnection();
  await connectionPool();
  await wrongPasswordDemo();
})();
