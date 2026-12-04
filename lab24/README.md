# Лабораторная работа №24 — Koa.js + MongoDB

## Данные
- База данных: `bbmo_01_23`
- Коллекция: `users`
- Группа в HTTP-заголовке: `X-Group: ББМО-01-23`
- Порт: `3000`

## Установка (PowerShell)
Открой PowerShell в папке `lab24`:
```powershell
Copy-Item .env.example .env
npm install
```
Убедись, что MongoDB Server запущен, затем:
```powershell
npm run task1
```
Остальные уровни используют тот же сервер и расширяют функциональность:
```powershell
npm run task2
npm run task3
npm run task4
npm run task5
```
Каждая команда запускает приложение; для демонстрации соответствующего уровня используй эндпоинты ниже.

## API
- `GET /api/users?page=1&limit=10`
- `GET /api/users/:id`
- `POST /api/users` (JWT)
- `PUT /api/users/:id` (JWT)
- `DELETE /api/users/:id` (JWT; администратор или владелец)
- `GET /api/users/search?q=Никита`
- `GET /api/users/stats`
- `GET /api/users/export`
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`
- `GET /api/admin/users` (роль admin)
- `GET /health`, `/ready`, `/metrics`, `/openapi.json`

## Быстрый тест в PowerShell
В другом окне PowerShell:
```powershell
Invoke-RestMethod http://localhost:3000/health
Invoke-RestMethod 'http://localhost:3000/api/users?page=1&limit=5'
```
Регистрация:
```powershell
$body = @{name='Никита Шикель';email='nikita.lab24@example.com';password='secret123';group_name='ББМО-01-23';age=20;course=2} | ConvertTo-Json
$reg = Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/auth/register -ContentType 'application/json' -Body $body
$reg
```
Сохрани access token:
```powershell
$token = $reg.accessToken
$headers = @{Authorization="Bearer $token"}
```
Создание пользователя:
```powershell
$user = @{name='Тестовый пользователь';email='test.lab24@example.com';group_name='ББМО-01-23';age=19;course=2} | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/users -Headers $headers -ContentType 'application/json' -Body $user
```

## Что фиксировать для отчёта
Задание 1: структура, запуск, GET, POST, ошибки валидации, 404, X-Group.
Задание 2: модели, сервисы, контроллеры, middleware, Joi, дубликат email.
Задание 3: пагинация, фильтрация, сортировка, поиск, ошибки query, статистика, CSV.
Задание 4: регистрация, JWT, защищённый запрос, 401, 403, refresh, bcrypt, rate limit и логи.
Задание 5: структура, OpenAPI, health, metrics, тесты/coverage, CI/CD, Docker и WebSocket.

> Примечание: это учебный локальный стенд. Для production нужно дополнительно настроить хранение refresh-токенов, ротацию секретов, HTTPS и полноценную CI/CD-инфраструктуру.
