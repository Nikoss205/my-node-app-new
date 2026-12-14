# Лабораторная работа №23
## Исследование методов работы с MongoDB средствами Node.js

**Выполнил:** Шикель Никита  
**Группа:** 401

Проект изолирован в папке `lab23`. Он не изменяет зависимости и исходные файлы корневого проекта `my-node-app-new`.

## 1. Требования

- Node.js 20 или новее.
- MongoDB Server и `mongosh`.
- Для заданий 4 и 5 MongoDB должна работать как replica set (даже из одного узла).
- Windows PowerShell или CMD.

## 2. Установка

Откройте терминал в папке `my-node-app-new\lab23`:

```powershell
npm install
Copy-Item .env.example .env
```

Откройте `.env` и проверьте `MONGODB_URI`. Для локального сервера без авторизации:
`mongodb://127.0.0.1:27017/?replicaSet=rs0`

База `bbmo_01_23` и коллекции создаются MongoDB автоматически при первой записи.

## 3. Подготовка MongoDB Replica Set

Задания 1–3 можно выполнять на обычном сервере MongoDB. Для заданий 4–5 нужен replica set.

Если MongoDB установлена как служба Windows, сначала остановите её из PowerShell от имени администратора:

```powershell
net stop MongoDB
```

Создайте каталог данных, если его ещё нет:

```powershell
New-Item -ItemType Directory -Force C:\data\db
```

Запустите сервер в отдельном окне терминала (оставьте окно открытым):

```powershell
mongod --dbpath C:\data\db --port 27017 --replSet rs0 --bind_ip 127.0.0.1
```

Во втором окне выполните:

```powershell
mongosh
```

В консоли `mongosh`:

```javascript
rs.initiate()
rs.status()
```

Дождитесь состояния `PRIMARY`. Если replica set уже инициализирован, повторно `rs.initiate()` выполнять не нужно.

> Если MongoDB уже запускается службой с другим `dbPath`, используйте её фактический каталог данных. Не запускайте два процесса MongoDB на одном порту или одном каталоге данных.

## 4. Запуск заданий

Из папки `lab23`:

```powershell
npm run task1
npm run task2
npm run task3
npm run task4
npm start
```

Задания 1–4 запускаются по отдельности. Для задания 5 `npm start` запускает Koa API на порту 3000 и WebSocket на порту 3001.

Для задания 3 миллион документов создаётся только при запуске скрипта и только если коллекция `large_students` ещё не содержит их. Количество можно изменить в `.env` через `LARGE_DATA_COUNT`.

## 5. Проверка REST API

Примеры для PowerShell:

```powershell
Invoke-RestMethod http://localhost:3000/api/students
Invoke-RestMethod http://localhost:3000/api/students/stats
Invoke-RestMethod "http://localhost:3000/api/students/search?q=Никита"
Invoke-RestMethod http://localhost:3000/api/metrics
```

Создание студента:

```powershell
$body = @{
  name = "Никита Шикель"
  group_name = "401"
  course = 2
  grade = 4.7
  email = "nikita.shikel@example.com"
} | ConvertTo-Json

Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/students `
  -ContentType "application/json" -Body $body
```

Массовая вставка:

```powershell
$body = @(
  @{ name = "Анна"; group_name = "401"; course = 2; grade = 4.5; email = "anna.lab@example.com" },
  @{ name = "Олег"; group_name = "401"; course = 2; grade = 4.2; email = "oleg.lab@example.com" }
) | ConvertTo-Json

Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/students/batch `
  -ContentType "application/json" -Body $body
```

Получить одного студента: `GET /api/students/:id`  
Обновить: `PUT /api/students/:id`  
Удалить: `DELETE /api/students/:id`  
Пагинация: `GET /api/students?limit=10&offset=0`  
Фильтр по группе: `GET /api/students?group_name=401`  
Сортировка: `GET /api/students?sort=grade&order=desc`

## 6. WebSocket

Подключение клиента: `ws://localhost:3001`. Сервер отправляет JSON-события `insert`, `update`, `delete` и `replace`, полученные из Change Streams.

## 7. Что зафиксировать для отчёта

Сделайте скриншоты терминала/PowerShell:

1. Задание 1: успешное подключение, сведения о сервере, heartbeat, ошибка подключения с неверным URI.
2. Задание 2: `insertOne`, `insertMany`, выборка с фильтром, сортировка/пагинация, обновления, удаления, проекция.
3. Задание 3: итерация курсора, потоковая обработка, агрегации, `$lookup`, индексы, `explain`, текстовый поиск.
4. Задание 4: `rs.status()`, успешная транзакция, откат, Change Stream, Read Preference.
5. Задание 5: структура папок, запуск сервера, REST-запросы, batch-транзакция, статистика, поиск, WebSocket, Change Stream, метрики и логи.

## 8. Git

Из корневой папки репозитория:

```powershell
git status
git add lab23
git commit -m "Добавлена лабораторная работа №23 по MongoDB"
git push
```

Добавляйте только папку `lab23`, если в коммит не должны попасть другие изменения проекта. Перед `git add` проверьте `git status`.
