/**
 * Задание 2 — Средний уровень
 * Создание таблицы students и CRUD-операции через пул соединений
 */

require('dotenv').config();
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host:            process.env.DB_HOST     || 'localhost',
  port:            parseInt(process.env.DB_PORT) || 3306,
  user:            process.env.DB_USER     || 'student',
  password:        process.env.DB_PASSWORD || '',
  database:        process.env.DB_NAME     || 'bbmo_01_23',
  connectionLimit: 10,
  waitForConnections: true,
});

// ─── 1. Создание таблицы ──────────────────────────────────────────────────────
async function createTable() {
  console.log('\n=== Создание таблицы ===');
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS students (
      id         INT           NOT NULL AUTO_INCREMENT,
      name       VARCHAR(100)  NOT NULL,
      group_name VARCHAR(20)   NOT NULL,
      course     INT           NOT NULL,
      grade      DECIMAL(3,2)  DEFAULT NULL,
      created_at TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);
  console.log('✔ Таблица students создана (или уже существует)');
}

// ─── 2. INSERT ────────────────────────────────────────────────────────────────
async function insertStudents() {
  console.log('\n=== INSERT ===');

  // Одиночная вставка
  const [single] = await pool.execute(
    'INSERT INTO students (name, group_name, course, grade) VALUES (?, ?, ?, ?)',
    ['Иван', 'ББМО-01-23', 2, 4.50]
  );
  console.log(`✔ Вставлен студент: id=${single.insertId}, affectedRows=${single.affectedRows}`);

  // Множественная вставка
  const [multi] = await pool.query(
    'INSERT INTO students (name, group_name, course, grade) VALUES (?, ?, ?, ?), (?, ?, ?, ?), (?, ?, ?, ?)',
    [
      'Мария', 'ББМО-01-23', 2, 3.80,
      'Петр',  'ББМО-01-23', 2, 4.20,
      'Анна',  'ББМО-01-23', 3, 4.80,
    ]
  );
  console.log(`✔ Вставлено 3 студента: affectedRows=${multi.affectedRows}`);
}

// ─── 3. SELECT ────────────────────────────────────────────────────────────────
async function selectStudents() {
  console.log('\n=== SELECT ===');

  // Все студенты
  const [all] = await pool.execute('SELECT * FROM students');
  console.log('Все студенты:');
  all.forEach(s =>
    console.log(`  id=${s.id}, name=${s.name}, group=${s.group_name}, grade=${s.grade}`)
  );

  // С фильтром и сортировкой по оценке
  const [filtered] = await pool.execute(
    'SELECT id, name, grade FROM students WHERE group_name = ? ORDER BY grade DESC',
    ['ББМО-01-23']
  );
  console.log('\nСтуденты группы ББМО-01-23 (сортировка по grade DESC):');
  filtered.forEach(s =>
    console.log(`  id=${s.id}, name=${s.name}, grade=${s.grade}`)
  );

  // Пагинация — первые 2 записи, пропустить 1
  const limit  = 2;
  const offset = 1;
  const [page] = await pool.execute(
    'SELECT * FROM students LIMIT ? OFFSET ?',
    [limit, offset]
  );
  console.log(`\nПагинация (LIMIT ${limit} OFFSET ${offset}):`);
  page.forEach(s =>
    console.log(`  id=${s.id}, name=${s.name}`)
  );
}

// ─── 4. UPDATE ────────────────────────────────────────────────────────────────
async function updateStudent() {
  console.log('\n=== UPDATE ===');

  // Узнаем id первого студента
  const [[first]] = await pool.execute('SELECT id FROM students LIMIT 1');
  const id = first.id;

  // Первое обновление — changedRows=1
  const [upd1] = await pool.execute(
    'UPDATE students SET grade = ? WHERE id = ?',
    [5.00, id]
  );
  console.log(`✔ Обновлён студент id=${id}: affectedRows=${upd1.affectedRows}, changedRows=${upd1.changedRows}`);

  // Повторное обновление тем же значением — changedRows=0
  const [upd2] = await pool.execute(
    'UPDATE students SET grade = ? WHERE id = ?',
    [5.00, id]
  );
  console.log(`✔ Повторное обновление: affectedRows=${upd2.affectedRows}, changedRows=${upd2.changedRows}`);
  console.log('  → affectedRows=1 (строка найдена), changedRows=0 (значение не изменилось)');
}

// ─── 5. DELETE ────────────────────────────────────────────────────────────────
async function deleteStudent() {
  console.log('\n=== DELETE ===');

  // Удаляем первого студента
  const [[first]] = await pool.execute('SELECT id FROM students LIMIT 1');
  const id = first.id;

  const [del] = await pool.execute('DELETE FROM students WHERE id = ?', [id]);
  console.log(`✔ Удалён студент id=${id}: affectedRows=${del.affectedRows}`);
}

// ─── 6. Демонстрация SQL-инъекции ────────────────────────────────────────────
async function sqlInjectionDemo() {
  console.log('\n=== Защита от SQL-инъекции ===');

  const maliciousInput = "'; DROP TABLE students; --";
  console.log(`Попытка инъекции: "${maliciousInput}"`);

  // БЕЗОПАСНО — параметризованный запрос
  try {
    const [safe] = await pool.execute(
      'SELECT * FROM students WHERE name = ?',
      [maliciousInput]
    );
    console.log(`✔ Параметризованный запрос безопасен. Найдено строк: ${safe.length}`);
    console.log('  → Вредоносная строка передана как данные, SQL не выполнился');
  } catch (err) {
    console.error('✖ Ошибка параметризованного запроса:', err.message);
  }

  // ОПАСНО — конкатенация (только показываем строку, не выполняем!)
  const dangerousSQL = `SELECT * FROM students WHERE name = '${maliciousInput}'`;
  console.log(`\n✖ ОПАСНЫЙ запрос (НЕ выполняется, только для показа):`);
  console.log(`  ${dangerousSQL}`);
  console.log('  → Такой запрос привёл бы к удалению таблицы students!');
}

// ─── Запуск ───────────────────────────────────────────────────────────────────
(async () => {
  try {
    await createTable();
    await insertStudents();
    await selectStudents();
    await updateStudent();
    await deleteStudent();
    await sqlInjectionDemo();
  } catch (err) {
    console.error(`\n✖ Критическая ошибка: [${err.code}] ${err.message}`);
  } finally {
    await pool.end();
    console.log('\n✔ Пул соединений закрыт');
  }
})();
