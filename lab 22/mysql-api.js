require('dotenv').config();
const Koa = require('koa');
const Router = require('koa-router');
const bodyParser = require('koa-bodyparser');
const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'student',
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'bbmo_01_23',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  allowPublicKeyRetrieval: true
});

// ===== Метрики =====
let queries = 0, totalTime = 0, errorsCount = 0, cacheHits = 0, cacheMisses = 0;
function getMetrics() {
  const totalCache = cacheHits + cacheMisses;
  return {
    queries,
    avgTime: queries ? Number((totalTime / queries).toFixed(2)) : 0,
    errors: errorsCount,
    cacheHitRate: totalCache ? Number((cacheHits / totalCache).toFixed(2)) : 0
  };
}

// ===== Кэш (TTL 60 сек) =====
const cacheStore = new Map();
const TTL_MS = 60 * 1000;
function cacheGet(key) {
  const entry = cacheStore.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expires) { cacheStore.delete(key); return null; }
  return entry.value;
}
function cacheSet(key, value) { cacheStore.set(key, { value, expires: Date.now() + TTL_MS }); }
function cacheInvalidate(prefix) {
  for (const key of cacheStore.keys()) if (key.startsWith(prefix)) cacheStore.delete(key);
}
function cacheStats() { return { size: cacheStore.size, ttlMs: TTL_MS, keys: [...cacheStore.keys()] }; }

// ===== Обёртка запросов с логированием и метриками =====
async function query(sql, params = []) {
  const start = Date.now();
  try {
    const [rows] = await pool.execute(sql, params);
    const time = Date.now() - start;
    queries += 1; totalTime += time;
    console.log(`[${new Date().toISOString()}] ${sql} (${time}ms)`);
    return rows;
  } catch (err) {
    errorsCount += 1;
    console.error(`[${new Date().toISOString()}] ERROR: ${sql} -> ${err.message}`);
    throw err;
  }
}

// ===== Валидация =====
const GROUP_REGEX = /^ББМО-\d{2}-\d{2}$/;
function validateStudent(data, isUpdate = false) {
  const errors = [];
  if (!isUpdate || data.name !== undefined) {
    if (!data.name || typeof data.name !== 'string' || data.name.trim().length < 2 || data.name.length > 100) {
      errors.push('name: обязательное поле, длина от 2 до 100 символов');
    }
  }
  if (!isUpdate || data.group_name !== undefined) {
    if (!data.group_name || !GROUP_REGEX.test(data.group_name)) {
      errors.push('group_name: обязательное поле, формат ББМО-XX-XX');
    }
  }
  if (!isUpdate || data.course !== undefined) {
    if (!Number.isInteger(data.course) || data.course < 1 || data.course > 4) {
      errors.push('course: целое число от 1 до 4');
    }
  }
  if (data.grade !== null && data.grade !== undefined) {
    if (typeof data.grade !== 'number' || data.grade < 0 || data.grade > 5) {
      errors.push('grade: число от 0 до 5 или null');
    }
  }
  return errors;
}

// ===== Миграции (прямо тут, без отдельных .sql файлов) =====
async function runMigrations() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS migrations (
      id INT PRIMARY KEY AUTO_INCREMENT,
      name VARCHAR(255) NOT NULL UNIQUE,
      applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  const migrations = [
    {
      name: '001_create_students.sql',
      sql: `CREATE TABLE IF NOT EXISTS students (
        id INT PRIMARY KEY AUTO_INCREMENT,
        name VARCHAR(100) NOT NULL,
        group_name VARCHAR(20) NOT NULL,
        course INT NOT NULL,
        grade DECIMAL(3,2),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
    },
    {
      name: '002_create_groups.sql',
      sql: 'CREATE TABLE IF NOT EXISTS `groups` (' +
        'id INT PRIMARY KEY AUTO_INCREMENT, ' +
        'name VARCHAR(20) NOT NULL UNIQUE, ' +
        'created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP' +
        ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'
    }
  ];

  let applied = 0;
  for (const m of migrations) {
    const [rows] = await pool.query('SELECT id FROM migrations WHERE name = ?', [m.name]);
    if (rows.length) continue;
    await pool.query(m.sql);
    await pool.query('INSERT INTO migrations (name) VALUES (?)', [m.name]);
    applied += 1;
    console.log(`[MIGRATE] Применена: ${m.name}`);
  }
  return applied;
}

async function rollbackLast() {
  const [rows] = await pool.query('SELECT name FROM migrations ORDER BY id DESC LIMIT 1');
  if (!rows.length) { console.log('[ROLLBACK] Нет применённых миграций'); return null; }
  const name = rows[0].name;
  const drop = name === '001_create_students.sql' ? 'DROP TABLE IF EXISTS students'
    : name === '002_create_groups.sql' ? 'DROP TABLE IF EXISTS `groups`' : null;
  if (drop) await pool.query(drop);
  await pool.query('DELETE FROM migrations WHERE name = ?', [name]);
  console.log(`[ROLLBACK] Откачена: ${name}`);
  return name;
}

// ===== Студенты: бизнес-логика =====
async function listStudents({ limit = 10, offset = 0, group_name, course, grade_min, grade_max, sortBy = 'id', sortOrder = 'ASC' }) {
  const allowedSort = ['name', 'grade', 'created_at', 'id'];
  const safeSortBy = allowedSort.includes(sortBy) ? sortBy : 'id';
  const safeSortOrder = String(sortOrder).toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
  const safeLimit = Number(limit) || 10;
  const safeOffset = Number(offset) || 0;

  const where = [];
  const params = [];
  if (group_name) { where.push('group_name = ?'); params.push(group_name); }
  if (course) { where.push('course = ?'); params.push(Number(course)); }
  if (grade_min !== undefined) { where.push('grade >= ?'); params.push(Number(grade_min)); }
  if (grade_max !== undefined) { where.push('grade <= ?'); params.push(Number(grade_max)); }
  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';

  const countRows = await query(`SELECT COUNT(*) AS total FROM students ${whereSql}`, params);
  const total = countRows[0].total;
  const rows = await query(
    `SELECT * FROM students ${whereSql} ORDER BY ${safeSortBy} ${safeSortOrder} LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    params
  );
  return { data: rows, pagination: { total, limit: safeLimit, offset: safeOffset, pages: Math.ceil(total / safeLimit) } };
}

async function getStudentById(id) {
  const rows = await query('SELECT * FROM students WHERE id = ?', [id]);
  return rows[0] || null;
}

async function createStudent(data) {
  const errors = validateStudent(data);
  if (errors.length) { const e = new Error('Ошибка валидации: ' + errors.join('; ')); e.validation = errors; throw e; }
  const result = await query(
    'INSERT INTO students (name, group_name, course, grade) VALUES (?, ?, ?, ?)',
    [data.name.trim(), data.group_name, data.course, data.grade ?? null]
  );
  return getStudentById(result.insertId);
}

async function createStudentsBatch(students) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    console.log('[TRANSACTION] Начало транзакции');
    let created = 0;
    for (const s of students) {
      const errors = validateStudent(s);
      if (errors.length) throw Object.assign(new Error('Ошибка валидации: ' + errors.join('; ')), { validation: errors });
      await connection.execute(
        'INSERT INTO students (name, group_name, course, grade) VALUES (?, ?, ?, ?)',
        [s.name.trim(), s.group_name, s.course, s.grade ?? null]
      );
      created += 1;
      console.log(`✔ INSERT ${created} выполнен`);
    }
    await connection.commit();
    console.log('[TRANSACTION] COMMIT');
    return { created, transaction: 'committed' };
  } catch (err) {
    await connection.rollback();
    console.log('[TRANSACTION] ROLLBACK:', err.message);
    err.transaction = 'rolled back';
    throw err;
  } finally {
    connection.release();
  }
}

async function updateStudent(id, data) {
  const errors = validateStudent(data, true);
  if (errors.length) { const e = new Error('Ошибка валидации: ' + errors.join('; ')); e.validation = errors; throw e; }
  const fields = []; const params = [];
  for (const key of ['name', 'group_name', 'course', 'grade']) {
    if (data[key] !== undefined) { fields.push(`${key} = ?`); params.push(data[key]); }
  }
  if (!fields.length) return getStudentById(id);
  params.push(id);
  await query(`UPDATE students SET ${fields.join(', ')} WHERE id = ?`, params);
  return getStudentById(id);
}

async function deleteStudent(id) {
  await query('DELETE FROM students WHERE id = ?', [id]);
  return { deleted: true };
}

async function getStudentStats() {
  const totalsRows = await query(
    'SELECT COUNT(*) AS total, AVG(grade) AS avgGrade, MIN(grade) AS minGrade, MAX(grade) AS maxGrade FROM students'
  );
  const totals = totalsRows[0];
  const byGroup = await query('SELECT group_name, COUNT(*) AS count FROM students GROUP BY group_name');
  const byCourse = await query('SELECT course, COUNT(*) AS count FROM students GROUP BY course');
  return {
    total: totals.total,
    averageGrade: totals.avgGrade !== null ? Number(totals.avgGrade).toFixed(2) : null,
    minGrade: totals.minGrade,
    maxGrade: totals.maxGrade,
    byGroup: Object.fromEntries(byGroup.map(r => [r.group_name, r.count])),
    byCourse: Object.fromEntries(byCourse.map(r => [r.course, r.count]))
  };
}

// ===== Группы: бизнес-логика =====
async function listGroups() { return query('SELECT * FROM `groups` ORDER BY name'); }

async function createGroup(data) {
  if (!data.name || typeof data.name !== 'string') {
    const e = new Error('name обязательно для группы'); e.validation = ['name обязательно']; throw e;
  }
  const result = await query('INSERT INTO `groups` (name) VALUES (?)', [data.name]);
  const rows = await query('SELECT * FROM `groups` WHERE id = ?', [result.insertId]);
  return rows[0];
}

async function studentsOfGroup(id) {
  const groupRows = await query('SELECT * FROM `groups` WHERE id = ?', [id]);
  if (!groupRows[0]) return null;
  const students = await query('SELECT * FROM students WHERE group_name = ?', [groupRows[0].name]);
  return { group: groupRows[0], students };
}

// ===== Koa приложение =====
const app = new Koa();
const router = new Router();

app.use(async (ctx, next) => {
  try {
    await next();
  } catch (err) {
    const map = { ER_DUP_ENTRY: 409, ER_NO_REFERENCED_ROW: 400, ER_NO_REFERENCED_ROW_2: 400, ECONNREFUSED: 503 };
    const status = err.validation ? 422 : (map[err.code] || err.status || 500);
    ctx.status = status;
    ctx.body = { error: true, message: err.message, code: err.code || null, details: err.validation || undefined };
    ctx.app.emit('error', err, ctx);
  }
});

app.use(bodyParser());

// --- students ---
router.get('/api/students/stats', async (ctx) => { ctx.body = await getStudentStats(); });

router.get('/api/students', async (ctx) => {
  const cacheKey = 'students:' + JSON.stringify(ctx.query);
  const cached = cacheGet(cacheKey);
  if (cached) { cacheHits += 1; ctx.body = cached; return; }
  cacheMisses += 1;
  const result = await listStudents(ctx.query);
  cacheSet(cacheKey, result);
  ctx.body = result;
});

router.get('/api/students/:id', async (ctx) => {
  const student = await getStudentById(ctx.params.id);
  if (!student) { ctx.status = 404; ctx.body = { error: true, message: 'Студент не найден' }; return; }
  ctx.body = student;
});

router.post('/api/students/batch', async (ctx) => {
  const result = await createStudentsBatch(ctx.request.body);
  cacheInvalidate('students:');
  ctx.status = 201;
  ctx.body = result;
});

router.post('/api/students', async (ctx) => {
  const student = await createStudent(ctx.request.body);
  cacheInvalidate('students:');
  ctx.status = 201;
  ctx.body = student;
});

router.put('/api/students/:id', async (ctx) => {
  const student = await updateStudent(ctx.params.id, ctx.request.body);
  cacheInvalidate('students:');
  ctx.body = student;
});

router.delete('/api/students/:id', async (ctx) => {
  await deleteStudent(ctx.params.id);
  cacheInvalidate('students:');
  ctx.body = { deleted: true };
});

// --- groups ---
router.get('/api/groups', async (ctx) => { ctx.body = await listGroups(); });

router.post('/api/groups', async (ctx) => {
  const group = await createGroup(ctx.request.body);
  ctx.status = 201;
  ctx.body = group;
});

router.get('/api/groups/:id/students', async (ctx) => {
  const result = await studentsOfGroup(ctx.params.id);
  if (!result) { ctx.status = 404; ctx.body = { error: true, message: 'Группа не найдена' }; return; }
  ctx.body = result;
});

// --- метрики и кэш ---
router.get('/api/metrics', (ctx) => { ctx.body = getMetrics(); });
router.get('/api/cache/stats', (ctx) => { ctx.body = cacheStats(); });

app.use(router.routes());
app.use(router.allowedMethods());

app.on('error', (err) => console.error('[APP ERROR]', err.message));

const PORT = process.env.PORT || 3000;

async function start() {
  console.log('[INFO] Пул MySQL создан (лимит: 10)');
  const applied = await runMigrations();
  console.log(`[INFO] Миграции применены: ${applied}`);
  app.listen(PORT, () => console.log(`[INFO] Koa-сервер запущен на порту ${PORT}`));
}

if (require.main === module) {
  if (process.argv.includes('--rollback')) {
    rollbackLast().then(() => process.exit(0)).catch((err) => { console.error(err); process.exit(1); });
  } else {
    start().catch((err) => { console.error('[FATAL]', err.message); process.exit(1); });
  }
}

module.exports = app;
