require('dotenv').config();
const dao = require('./mysql-dao');

async function main() {
  console.log('=== StudentDAO (группа ББМО-01-23) ===');

  console.log('\n--- Создание с валидацией ---');
  try {
    const s = await dao.create({ name: 'Иван', group_name: 'ББМО-01-23', course: 1, grade: 4.5 });
    console.log(`✔ Создан: id=${s.id}, name=${s.name}`);
  } catch (e) { console.log(`✖ Ошибка: ${e.message}`); }

  try {
    await dao.create({ name: 'И', group_name: 'ББМО-01-23', course: 1, grade: 4.5 });
  } catch (e) { console.log(`✖ Ошибка: ${e.message}`); }

  try {
    await dao.create({ name: 'Олег', group_name: 'bad-group', course: 1, grade: 4.5 });
  } catch (e) { console.log(`✖ Ошибка: ${e.message}`); }

  console.log('\n--- Пагинация ---');
  const page = await dao.findAll({ limit: 5, offset: 0 });
  console.log(`Всего: ${page.pagination.total}, Страница: ${page.pagination.page}/${page.pagination.pages}`);
  page.data.forEach(s => console.log(`id=${s.id}, name=${s.name}, group=${s.group_name}, grade=${s.grade}`));

  console.log('\n--- Фильтры ---');
  const byGroup = await dao.findAll({ group_name: 'ББМО-01-23', course: 1 });
  console.log(`Найдено: ${byGroup.pagination.total} студентов`);

  const byGrade = await dao.findAll({ grade_min: 4.0, grade_max: 5.0 });
  console.log(`Найдено (оценка 4.0-5.0): ${byGrade.pagination.total} студентов`);

  console.log('\n--- Поиск ---');
  const found = await dao.search('Иван');
  console.log(`Найдено: ${found.length} студентов`);
  found.forEach(s => console.log(`id=${s.id}, name=${s.name}`));

  console.log('\n--- Статистика ---');
  console.log(await dao.getStats());

  process.exit(0);
}

main().catch(err => { console.error(err); process.exit(1); });
