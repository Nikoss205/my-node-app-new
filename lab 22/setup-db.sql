-- Запускать от имени root: mysql -u root -p < setup-db.sql
-- Создаёт БД и пользователя student для лабораторной работы

-- 1. Создать базу данных
CREATE DATABASE IF NOT EXISTS bbmo_01_23
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

-- 2. Создать пользователя student (замени 'your_password' на свой пароль)
CREATE USER IF NOT EXISTS 'student'@'localhost' IDENTIFIED BY '123456';

-- 3. Выдать права на базу bbmo_01_23
GRANT ALL PRIVILEGES ON bbmo_01_23.* TO 'student'@'localhost';

-- 4. Применить права
FLUSH PRIVILEGES;

SELECT 'БД и пользователь student созданы!' AS result;
