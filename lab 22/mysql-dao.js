require('dotenv').config();
const mysql = require('mysql2/promise');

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

class StudentDAO {
  async create(data) {
    const errors = validateStudent(data);
    if (errors.length) {
      const err = new Error('Ошибка валидации: ' + errors.join('; '));
      err.validation = errors;
      throw err;
    }
    const [result] = await pool.execute(
      'INSERT INTO students (name, group_name, course, grade) VALUES (?, ?, ?, ?)',
      [data.name.trim(), data.group_name, data.course, data.grade ?? null]
    );
    return this.findById(result.insertId);
  }

  async findById(id) {
    const [rows] = await pool.execute('SELECT * FROM students WHERE id = ?', [id]);
    return rows[0] || null;
  }

  async findAll(options = {}) {
    const {
      limit = 10,
      offset = 0,
      group_name,
      course,
      grade_min,
      grade_max,
      sortBy = 'id',
      sortOrder = 'ASC'
    } = options;

    const allowedSort = ['name', 'grade', 'created_at', 'id'];
    const safeSortBy = allowedSort.includes(sortBy) ? sortBy : 'id';
    const safeSortOrder = String(sortOrder).toUpperCase() === 'DESC' ? 'DESC' : 'ASC';

    const where = [];
    const params = [];
    if (group_name) { where.push('group_name = ?'); params.push(group_name); }
    if (course) { where.push('course = ?'); params.push(course); }
    if (grade_min !== undefined) { where.push('grade >= ?'); params.push(grade_min); }
    if (grade_max !== undefined) { where.push('grade <= ?'); params.push(grade_max); }
    const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';

    const [countRows] = await pool.execute(
      `SELECT COUNT(*) AS total FROM students ${whereSql}`,
      params
    );
    const total = countRows[0].total;

    const [rows] = await pool.query(
      `SELECT * FROM students ${whereSql} ORDER BY ${safeSortBy} ${safeSortOrder} LIMIT ? OFFSET ?`,
      [...params, Number(limit), Number(offset)]
    );

    return {
      data: rows,
      pagination: {
        total,
        limit: Number(limit),
        offset: Number(offset),
        page: Math.floor(offset / limit) + 1,
        pages: Math.ceil(total / limit)
      }
    };
  }

  async update(id, data) {
    const errors = validateStudent(data, true);
    if (errors.length) {
      const err = new Error('Ошибка валидации: ' + errors.join('; '));
      err.validation = errors;
      throw err;
    }
    const fields = [];
    const params = [];
    for (const key of ['name', 'group_name', 'course', 'grade']) {
      if (data[key] !== undefined) {
        fields.push(`${key} = ?`);
        params.push(data[key]);
      }
    }
    if (!fields.length) return this.findById(id);
    params.push(id);
    const [result] = await pool.execute(
      `UPDATE students SET ${fields.join(', ')} WHERE id = ?`,
      params
    );
    return {
      affectedRows: result.affectedRows,
      changedRows: result.changedRows,
      student: await this.findById(id)
    };
  }

  async delete(id) {
    const [result] = await pool.execute('DELETE FROM students WHERE id = ?', [id]);
    return { affectedRows: result.affectedRows };
  }

  async search(query) {
    const [rows] = await pool.execute(
      'SELECT * FROM students WHERE name LIKE ? ORDER BY name LIMIT 50',
      [`%${query}%`]
    );
    return rows;
  }

  async getStats() {
    const [[totals]] = await pool.query(
      'SELECT COUNT(*) AS total, AVG(grade) AS avgGrade, MIN(grade) AS minGrade, MAX(grade) AS maxGrade FROM students'
    );
    const [byGroup] = await pool.query(
      'SELECT group_name, COUNT(*) AS count FROM students GROUP BY group_name'
    );
    const [byCourse] = await pool.query(
      'SELECT course, COUNT(*) AS count FROM students GROUP BY course'
    );
    return {
      total: totals.total,
      averageGrade: totals.avgGrade !== null ? Number(totals.avgGrade).toFixed(2) : null,
      minGrade: totals.minGrade,
      maxGrade: totals.maxGrade,
      byGroup: Object.fromEntries(byGroup.map(r => [r.group_name, r.count])),
      byCourse: Object.fromEntries(byCourse.map(r => [r.course, r.count]))
    };
  }
}

module.exports = new StudentDAO();
module.exports.StudentDAO = StudentDAO;
module.exports.validateStudent = validateStudent;
module.exports.pool = pool;
