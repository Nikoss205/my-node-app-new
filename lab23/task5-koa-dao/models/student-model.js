export function validateStudent(data, { partial = false } = {}) {
  const errors = [];
  const fields = ['name', 'group_name', 'course', 'grade'];

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { valid: false, errors: ['Тело запроса должно быть JSON-объектом'] };
  }

  if (!partial) {
    for (const field of fields) {
      if (data[field] === undefined) errors.push(`Поле ${field} обязательно`);
    }
  }

  if (data.name !== undefined && (typeof data.name !== 'string' || data.name.trim().length < 2)) {
    errors.push('name должен быть строкой длиной не менее 2 символов');
  }
  if (data.group_name !== undefined && typeof data.group_name !== 'string') {
    errors.push('group_name должен быть строкой');
  }
  if (data.course !== undefined && (!Number.isInteger(data.course) || data.course < 1 || data.course > 4)) {
    errors.push('course должен быть целым числом от 1 до 4');
  }
  if (data.grade !== undefined && (typeof data.grade !== 'number' || data.grade < 0 || data.grade > 10)) {
    errors.push('grade должен быть числом от 0 до 10');
  }
  if (data.email !== undefined && (typeof data.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email))) {
    errors.push('email должен иметь корректный формат');
  }

  return { valid: errors.length === 0, errors };
}
