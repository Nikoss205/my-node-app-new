/**
 * Задание 3 — Продвинутый уровень
 * Обработка ошибок, потоковые запросы, транзакции
 */

require('dotenv').config();
const mysql = require('mysql2');        // callback API — нужен для .stream()
const mysqlP = require('mysql2/promise'); // promise API — для остального

const BASE_CONFIG = {
  host:     process.env.DB_HOST     || 'localhost',
  port:     parseInt(process.env.DB_PORT) || 3306,
  user:     process.env.DB_USER     || 'student',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME     || 'bbmo_01_23',
};

// Создаём основной пул (promise API)
function makePool(config = {}) {
  return mysqlP.createPool({
    ...BASE_CONFIG,
    ...config,
    connectionLimit: 10,
    waitForConnections: true,
  });
}

let pool = makePool();

// ─── 1. Демонстрация категорий ошибок ────────────────────────────────────────
async function demonstrateErrors() {
  console.log('\n=== Демонстрация ошибок ===');

  // 1а. ECONNREFUSED — несуществующий хост/порт
  try {
    const conn = await mysqlP.createConnection({ ...BASE_CONFIG, port: 9999 });
    await conn.end();
  } catch (err) {
    console.log(`[${err.code}] Сервер недоступен: ${BASE_CONFIG.host}:9999`);
  }

  // 1б. ER_ACCESS_DENIED_ERROR — неверный пароль
  try {
    const conn = await mysqlP.createConnection({ ...BASE_CONFIG, password: 'WRONG' });
    await conn.end();
  } catch (err) {
    console.log(`[${err.code}] Неверный пароль для пользователя ${BASE_CONFIG.user}`);
  }

  // 1в. ER_PARSE_ERROR — синтаксически неверный SQL
  try {
    await pool.execute('SELECT * FRM students');
  } catch (err) {
    console.log(`[${err.code}] Синтаксическая ошибка: SELECT * FRM students`);
  }

  // 1г. ER_DUP_ENTRY — дублирование уникального ключа
  // Создаём таблицу с уникальным ключом и вставляем дубликат
  try {
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS uniq_test (
        id   INT PRIMARY KEY,
        val  VARCHAR(50)
      ) ENGINE=InnoDB;
    `);
    await pool.execute('INSERT INTO uniq_test VALUES (1, "first")');
    await pool.execute('INSERT INTO uniq_test VALUES (1, "duplicate")'); // ← дубликат
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      console.log(`[${err.code}] Дублирование ключа: id=1`);
    } else {
      console.log(`[${err.code}] ${err.message}`);
    }
  }

  // 1д. ER_BAD_NULL_ERROR — NULL в NOT NULL столбец
  try {
    await pool.execute(
      'INSERT INTO students (name, group_name, course) VALUES (?, ?, ?)',
      [null, 'ББМО-01-23', 2]
    );
  } catch (err) {
    console.log(`[${err.code ?? 'ER_BAD_NULL_ERROR'}] NULL в NOT NULL столбце: name`);
  }
}

// ─── 2. Обработка ошибок пула ─────────────────────────────────────────────────
function demonstratePoolErrors() {
  console.log('\n=== Обработка ошибок пула ===');

  // Создаём пул через callback API — он поддерживает событие 'error'
  const cbPool = mysql.createPool({
    ...BASE_CONFIG,
    connectionLimit: 3,
  });

  cbPool.on('error', (err) => {
    console.log(`[POOL ERROR] ${err.code}`);
    if (['PROTOCOL_CONNECTION_LOST', 'ECONNREFUSED'].includes(err.code)) {
      console.log('[POOL] Пересоздание пула...');
      cbPool.end(() => {});
      pool = makePool(); // пересоздаём основной пул
    }
  });

  // Имитируем обычную работу — ошибок нет, всё хорошо
  cbPool.getConnection((err, conn) => {
    if (err) {
      console.log(`[POOL ERROR] ${err.code}: ${err.message}`);
    } else {
      console.log('[POOL] Соединение получено из пула');
      conn.release();
      console.log('[POOL] Соединение возвращено в пул');
    }
    cbPool.end(() => {});
  });
}

// ─── 3. Потоковый запрос (Streaming) ─────────────────────────────────────────
async function streamingDemo() {
  console.log('\n=== Потоковый запрос ===');

  // Создаём и наполняем таблицу big_data
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS big_data (
      id    INT AUTO_INCREMENT PRIMARY KEY,
      value DOUBLE,
      label VARCHAR(50)
    ) ENGINE=InnoDB;
  `);
  await pool.execute('TRUNCATE TABLE big_data');

  const TOTAL = 10000; // используем 10 000 — достаточно для демонстрации
  console.log(`Генерация ${TOTAL} записей...`);

  // Вставляем пачками по 1000
  const BATCH = 1000;
  for (let i = 0; i < TOTAL; i += BATCH) {
    const values = [];
    const placeholders = [];
    for (let j = 0; j < BATCH && i + j < TOTAL; j++) {
      values.push(Math.random(), `label_${i + j}`);
      placeholders.push('(?, ?)');
    }
    await pool.execute(
      `INSERT INTO big_data (value, label) VALUES ${placeholders.join(',')}`,
      values
    );
  }
  console.log('✔ Данные вставлены');

  // Потоковое чтение через callback API + .stream()
  return new Promise((resolve) => {
    const cbPool = mysql.createPool({ ...BASE_CONFIG, connectionLimit: 2 });
    const startMem  = process.memoryUsage().heapUsed;
    const startTime = Date.now();
    let count = 0;
    let peakMem = 0;

    console.log(`Чтение ${TOTAL} записей через .stream()...`);

    const query = cbPool.query('SELECT * FROM big_data');
    const stream = query.stream({ highWaterMark: 500 });

    stream.on('data', () => {
      count++;
      const mem = process.memoryUsage().heapUsed;
      if (mem > peakMem) peakMem = mem;

      if (count % (TOTAL / 5) === 0) {
        const pct = Math.round(count / TOTAL * 100);
        console.log(`[STREAM] Получено: ${count} (${pct}%)`);
      }
    });

    stream.on('end', () => {
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      const memMB   = ((peakMem - startMem) / 1024 / 1024).toFixed(1);
      console.log(`✔ Обработано за ${elapsed} сек`);
      console.log(`Пик памяти (дополнительно): ${memMB} МБ`);
      console.log('→ Streaming читает данные порциями — память не переполняется');
      cbPool.end(() => resolve());
    });

    stream.on('error', (err) => {
      console.error('✖ Ошибка стрима:', err.message);
      cbPool.end(() => resolve());
    });
  });
}

// ─── 4. Транзакции ────────────────────────────────────────────────────────────
async function transactionDemo() {
  console.log('\n=== Транзакция ===');

  // Убедимся, что таблица существует
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS students (
      id         INT AUTO_INCREMENT PRIMARY KEY,
      name       VARCHAR(100) NOT NULL,
      group_name VARCHAR(20)  NOT NULL,
      course     INT          NOT NULL,
      grade      DECIMAL(3,2),
      created_at TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    console.log('Начало транзакции');

    // INSERT 1 — успешно
    const [r1] = await connection.execute(
      'INSERT INTO students (name, group_name, course, grade) VALUES (?, ?, ?, ?)',
      ['Транзакция-1', 'ББМО-01-23', 2, 4.50]
    );
    console.log(`✔ INSERT 1 выполнен (id=${r1.insertId})`);

    // INSERT 2 — успешно
    const [r2] = await connection.execute(
      'INSERT INTO students (name, group_name, course, grade) VALUES (?, ?, ?, ?)',
      ['Транзакция-2', 'ББМО-01-23', 2, 3.90]
    );
    console.log(`✔ INSERT 2 выполнен (id=${r2.insertId})`);

    // INSERT 3 — намеренно ломаем: NULL в NOT NULL поле → откат
    await connection.execute(
      'INSERT INTO students (name, group_name, course) VALUES (?, ?, ?)',
      [null, 'ББМО-01-23', 2]
    );
    console.log('✔ INSERT 3 выполнен'); // сюда не дойдём

    await connection.commit();
    console.log('✔ Commit выполнен');
  } catch (err) {
    await connection.rollback();
    console.log(`✖ INSERT 3 не выполнен (${err.code ?? 'NULL ошибка'})`);
    console.log('Rollback выполнен — все изменения отменены');
  } finally {
    connection.release();
    console.log('Соединение возвращено в пул');
  }

  // Успешная транзакция (для демонстрации commit)
  console.log('\n--- Успешная транзакция (commit) ---');
  const conn2 = await pool.getConnection();
  try {
    await conn2.beginTransaction();
    const [r] = await conn2.execute(
      'INSERT INTO students (name, group_name, course, grade) VALUES (?, ?, ?, ?)',
      ['Успешный-commit', 'ББМО-01-23', 1, 5.00]
    );
    await conn2.commit();
    console.log(`✔ Транзакция завершена (commit): id=${r.insertId}`);
  } catch (err) {
    await conn2.rollback();
    console.log(`✖ Rollback: ${err.message}`);
  } finally {
    conn2.release();
    console.log('Соединение возвращено в пул');
  }
}

// ─── Запуск ───────────────────────────────────────────────────────────────────
(async () => {
  try {
    await demonstrateErrors();
    demonstratePoolErrors();
    // Небольшая задержка, чтоб pool errors успели отработать
    await new Promise(r => setTimeout(r, 300));
    await streamingDemo();
    await transactionDemo();
  } catch (err) {
    console.error(`\n✖ Необработанная ошибка: [${err.code}] ${err.message}`);
  } finally {
    await pool.end();
    console.log('\n✔ Завершено');
  }
})();
