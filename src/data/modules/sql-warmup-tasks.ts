import type { CourseTask } from "@/types/course";

const s1TopSchema = `CREATE TABLE products (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  price INTEGER NOT NULL,
  in_stock INTEGER NOT NULL
);`;
const s1TopSeed = `INSERT INTO products VALUES
  (1, 'USB Cable', 500, 1),
  (2, 'SSD 1TB', 7500, 1),
  (3, 'GPU 5090', 250000, 0),
  (4, 'Monitor 27"', 28000, 1),
  (5, 'Keyboard', 4500, 1),
  (6, 'Webcam', 3200, 1);`;

const s1GroupSchema = `CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  status TEXT NOT NULL,
  amount INTEGER NOT NULL
);`;
const s1GroupSeed = `INSERT INTO orders VALUES
  (1, 'paid', 2000),
  (2, 'paid', 3500),
  (3, 'pending', 1200),
  (4, 'canceled', 900),
  (5, 'paid', 1500),
  (6, 'pending', 800);`;

const s1JoinSchema = `CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL
);
CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  status TEXT NOT NULL,
  amount INTEGER NOT NULL
);`;
const s1JoinSeed = `INSERT INTO users VALUES (1, 'Алиса'), (2, 'Борис'), (3, 'Вера');
INSERT INTO orders VALUES
  (10, 1, 'paid', 4000),
  (11, 2, 'canceled', 1500),
  (12, 1, 'paid', 2500),
  (13, 3, 'paid', 9000);`;

const s2SimpleWinSchema = `CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  customer TEXT NOT NULL,
  amount INTEGER NOT NULL
);`;
const s2SimpleWinSeed = `INSERT INTO orders VALUES
  (1, 'Алиса', 3000),
  (2, 'Борис', 9500),
  (3, 'Вера', 5000),
  (4, 'Глеб', 9500);`;

const s3UpdateSchema = `CREATE TABLE books (
  id INTEGER PRIMARY KEY,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  price INTEGER NOT NULL
);`;
const s3UpdateSeed = `INSERT INTO books VALUES
  (1, 'go', 'Concurrency in Go', 1000),
  (2, 'sql', 'Postgres Internals', 1500),
  (3, 'go', 'Go Networking', 1200);`;

const s4EmailSchema = `CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL,
  name TEXT NOT NULL
);`;
const s4EmailSeed = `INSERT INTO users VALUES
  (1, 'alice@go.dev', 'Alice'),
  (2, 'bob@go.dev', 'Bob'),
  (3, 'carol@go.dev', 'Carol');`;

export const sqlWarmupTasks: CourseTask[] = [
  {
    id: "s1-st-select-where-limit",
    courseId: "sql-for-go",
    moduleSlug: "sql-joins-modeling",
    order: 0,
    title: "Первая выборка: SELECT + WHERE + ORDER BY + LIMIT",
    subtitle: "Спокойная разминка: найди топ-3 самых дорогих доступных товара от 1000₽",
    difficulty: "student",
    xp: 60,
    estimatedMinutes: 6,
    levelBadge: "Студент · SELECT",
    tags: ["sql", "SELECT", "WHERE", "ORDER BY", "LIMIT"],
    kind: "sql-exec",
    scenario:
      "Разминка с живой таблицей результатов: из таблицы `products` выбери 3 самых дорогих товара, которые **есть в наличии** (`in_stock = 1`) и стоят **не меньше 1000** (`price >= 1000`).",
    requirements: [
      "Верни колонки `id`, `title`, `price`.",
      "Условие: `in_stock = 1 AND price >= 1000`.",
      "Сортировка `ORDER BY price DESC` и ограничение `LIMIT 3`.",
    ],
    entryFile: "query.sql",
    language: "sql",
    referenceFiles: [
      { name: "schema.sql", language: "sql", readOnly: true, content: `${s1TopSchema}\n\n${s1TopSeed}` },
    ],
    starterCode: `-- Выбери id, title, price для топ-3 дорогих товаров в наличии (in_stock = 1, price >= 1000)
SELECT id, title, price
FROM products;
`,
    sqlConfig: {
      mode: "query",
      schemaSql: s1TopSchema,
      seedSql: s1TopSeed,
      orderMatters: true,
    },
    hints: [
      {
        level: 1,
        title: "Фильтрация WHERE",
        content: "Добавь `WHERE in_stock = 1 AND price >= 1000`.",
      },
      {
        level: 2,
        title: "Сортировка и лимит",
        content: "Добавь `ORDER BY price DESC LIMIT 3;`.",
      },
      {
        level: 3,
        title: "Проверка",
        content: "GPU 5090 не должна попасть (нет в наличии), а USB Cable — слишком дешёвый (< 1000).",
      },
    ],
    solutionCode: `SELECT id, title, price
FROM products
WHERE in_stock = 1
  AND price >= 1000
ORDER BY price DESC
LIMIT 3;
`,
    solutionExplanation:
      "Базовый каркас 80% запросов витрины: фильтрация (`WHERE`), сортировка (`ORDER BY`) и обрезка (`LIMIT`).",
  },
  {
    id: "s1-jr-group-by-status",
    courseId: "sql-for-go",
    moduleSlug: "sql-joins-modeling",
    order: 0,
    title: "Сводка заказов по статусам (GROUP BY + COUNT + SUM)",
    subtitle: "Посчитай количество заказов и сумму по каждому status",
    difficulty: "junior",
    xp: 80,
    estimatedMinutes: 8,
    levelBadge: "Junior · GROUP BY",
    tags: ["sql", "GROUP BY", "COUNT", "SUM"],
    kind: "sql-exec",
    scenario:
      "Для админки магазина нужен простой отчёт по статусам заказов из таблицы `orders`: для каждого `status` посчитай количество заказов (`orders_count`) и суммарную выручку (`total_amount`).",
    requirements: [
      "Верни колонки `status`, `orders_count`, `total_amount`.",
      "Используй `COUNT(*) AS orders_count` и `SUM(amount) AS total_amount` с `GROUP BY status`.",
      "Отсортируй по `total_amount DESC`.",
    ],
    entryFile: "query.sql",
    language: "sql",
    referenceFiles: [
      { name: "schema.sql", language: "sql", readOnly: true, content: `${s1GroupSchema}\n\n${s1GroupSeed}` },
    ],
    starterCode: `-- Верни status, orders_count, total_amount с сортировкой по total_amount DESC
SELECT status
FROM orders;
`,
    sqlConfig: {
      mode: "query",
      schemaSql: s1GroupSchema,
      seedSql: s1GroupSeed,
      orderMatters: true,
    },
    hints: [
      {
        level: 1,
        title: "Агрегатные функции",
        content: "`SELECT status, COUNT(*) AS orders_count, SUM(amount) AS total_amount FROM orders`.",
      },
      {
        level: 2,
        title: "Группировка",
        content: "Добавь `GROUP BY status`.",
      },
      {
        level: 3,
        title: "Сортировка",
        content: "В конце `ORDER BY total_amount DESC;`.",
      },
    ],
    solutionCode: `SELECT
    status,
    COUNT(*) AS orders_count,
    SUM(amount) AS total_amount
FROM orders
GROUP BY status
ORDER BY total_amount DESC;
`,
    solutionExplanation:
      "Агрегация по статусу за один проход в БД избавляет от загрузки всех заказов в память Go-сервиса.",
  },
  {
    id: "s1-jrp-inner-join-orders",
    courseId: "sql-for-go",
    moduleSlug: "sql-joins-modeling",
    order: 0,
    title: "INNER JOIN: Оплаченные заказы с именами клиентов",
    subtitle: "Соедини orders и users, переименуй колонки через AS и отфильтруй status = 'paid'",
    difficulty: "junior-plus",
    xp: 100,
    estimatedMinutes: 9,
    levelBadge: "Junior+ · JOIN",
    tags: ["sql", "INNER JOIN", "aliases"],
    kind: "sql-exec",
    scenario:
      "Шаг перед сложным `LEFT JOIN`: соедини таблицы `orders` и `users` по `o.user_id = u.id` и верни только оплаченные заказы (`o.status = 'paid'`) вместе с именем покупателя.",
    requirements: [
      "Верни колонки строго с именами: `order_id`, `user_name`, `amount`.",
      "Оставь только строки с `o.status = 'paid'`.",
      "Отсортируй по `amount DESC, order_id ASC`.",
    ],
    entryFile: "query.sql",
    language: "sql",
    referenceFiles: [
      { name: "schema.sql", language: "sql", readOnly: true, content: `${s1JoinSchema}\n\n${s1JoinSeed}` },
    ],
    starterCode: `-- Соедини orders (o) и users (u), верни order_id, user_name, amount для status = 'paid'
SELECT
    o.id AS order_id,
    u.name AS user_name,
    o.amount
FROM orders o;
`,
    sqlConfig: {
      mode: "query",
      schemaSql: s1JoinSchema,
      seedSql: s1JoinSeed,
      orderMatters: true,
    },
    hints: [
      {
        level: 1,
        title: "Синтаксис JOIN",
        content: "Добавь `JOIN users u ON u.id = o.user_id`.",
      },
      {
        level: 2,
        title: "Фильтр по статусу",
        content: "Добавь `WHERE o.status = 'paid'`.",
      },
      {
        level: 3,
        title: "Сортировка",
        content: "`ORDER BY o.amount DESC, o.id ASC;`.",
      },
    ],
    solutionCode: `SELECT
    o.id AS order_id,
    u.name AS user_name,
    o.amount
FROM orders o
JOIN users u ON u.id = o.user_id
WHERE o.status = 'paid'
ORDER BY o.amount DESC, o.id ASC;
`,
    solutionExplanation:
      "`INNER JOIN` с явными алиасами (`order_id`, `user_name`) позволяет удобно маппить результат прямо в Go-структуру через `pgx.RowToStructByName`.",
  },
  {
    id: "s2-jrp-simple-row-number",
    courseId: "sql-for-go",
    moduleSlug: "sql-cte-windows",
    order: 0,
    title: "Первая оконная функция: Нумерация заказов (ROW_NUMBER)",
    subtitle: "Спокойный шаг в WINDOW: пронумеруй все заказы от самого крупного к меньшему",
    difficulty: "junior-plus",
    xp: 110,
    estimatedMinutes: 9,
    levelBadge: "Junior+ · Window",
    tags: ["sql", "ROW_NUMBER", "window"],
    kind: "sql-exec",
    scenario:
      "Прежде чем делать `PARTITION BY` и `CTE`, попробуй самую простую оконную функцию: пронумеруй все заказы из таблицы `orders` по убыванию суммы (`amount DESC, id ASC`) в колонке `price_rank`!",
    requirements: [
      "Верни колонки `id`, `customer`, `amount`, `price_rank`.",
      "`price_rank` вычисляется через `ROW_NUMBER() OVER (ORDER BY amount DESC, id ASC)`.",
      "Отсортируй результат по `price_rank ASC`.",
    ],
    entryFile: "query.sql",
    language: "sql",
    referenceFiles: [
      { name: "schema.sql", language: "sql", readOnly: true, content: `${s2SimpleWinSchema}\n\n${s2SimpleWinSeed}` },
    ],
    starterCode: `-- Пронумеруй заказы по убыванию amount (при равенстве — по id ASC)
SELECT
    id,
    customer,
    amount
    -- TODO: добавь ROW_NUMBER() OVER (...) AS price_rank
FROM orders;
`,
    sqlConfig: {
      mode: "query",
      schemaSql: s2SimpleWinSchema,
      seedSql: s2SimpleWinSeed,
      orderMatters: true,
    },
    hints: [
      {
        level: 1,
        title: "Синтаксис OVER()",
        content: "Добавь через запятую `ROW_NUMBER() OVER (ORDER BY amount DESC, id ASC) AS price_rank`.",
      },
      {
        level: 2,
        title: "Финальная сортировка",
        content: "Добавь `ORDER BY price_rank ASC;` в конце запроса.",
      },
      {
        level: 3,
        title: "Заметь разницу с GROUP BY",
        content: "Оконная функция сохранила все 4 строки и просто дописала рядом номер 1, 2, 3, 4!",
      },
    ],
    solutionCode: `SELECT
    id,
    customer,
    amount,
    ROW_NUMBER() OVER (ORDER BY amount DESC, id ASC) AS price_rank
FROM orders
ORDER BY price_rank ASC;
`,
    solutionExplanation:
      "Базовое `ROW_NUMBER() OVER (ORDER BY ...)` — трамплин к партиционированным окнам (`PARTITION BY`) и сложным отчётам.",
  },
  {
    id: "s3-jr-update-returning",
    courseId: "sql-for-go",
    moduleSlug: "sql-mutations-pagination",
    order: 0,
    title: "Точечный UPDATE + RETURNING: Переоценка книг по Go",
    subtitle: "Увеличь цену книг категории 'go' на 200 и верни обновлённые строки за 1 запрос",
    difficulty: "junior",
    xp: 90,
    estimatedMinutes: 8,
    levelBadge: "Junior · RETURNING",
    tags: ["sql", "UPDATE", "RETURNING"],
    kind: "sql-exec",
    scenario:
      "Вместо `UPDATE` и последующего `SELECT` в Go-коде используй `RETURNING`! Увеличь цену (`price = price + 200`) только у книг с `category = 'go'` и верни `id, title, price` прямо из `UPDATE`.",
    requirements: [
      "Обнови только строки с `WHERE category = 'go'` (книга по `'sql'` должна остаться `1500`!).",
      "Прибавь `+ 200` к `price`.",
      "Добавь `RETURNING id, title, price`.",
    ],
    entryFile: "query.sql",
    language: "sql",
    referenceFiles: [
      { name: "schema.sql", language: "sql", readOnly: true, content: `${s3UpdateSchema}\n\n${s3UpdateSeed}` },
    ],
    starterCode: `-- Увеличь price на 200 только для category = 'go' и верни id, title, price через RETURNING
UPDATE books
SET price = price + 200;
`,
    sqlConfig: {
      mode: "query",
      schemaSql: s3UpdateSchema,
      seedSql: s3UpdateSeed,
      orderMatters: false,
      verifyStateSql: "SELECT id, category, price FROM books ORDER BY id ASC;",
    },
    hints: [
      {
        level: 1,
        title: "Не забудь WHERE!",
        content: "Добавь `WHERE category = 'go'` — иначе обновятся ВСЕ книги в таблице!",
      },
      {
        level: 2,
        title: "Возврат строк",
        content: "В конце допиши `RETURNING id, title, price;`.",
      },
      {
        level: 3,
        title: "Проверка",
        content: "Должны вернуться 2 строки с новыми ценами 1200 и 1400, а книга `sql` останется 1500.",
      },
    ],
    solutionCode: `UPDATE books
SET price = price + 200
WHERE category = 'go'
RETURNING id, title, price;
`,
    solutionExplanation:
      "`UPDATE ... RETURNING` — одна из лучших фич PostgreSQL: обновляет строки и сразу отдаёт актуальные значения в Go без второго запроса.",
  },
  {
    id: "s4-jrp-first-email-index",
    courseId: "sql-for-go",
    moduleSlug: "sql-indexes-explain",
    order: 0,
    title: "Первый индекс: Ускорь логин по email",
    subtitle: "Создай обычный B-Tree индекс по users(email) и посмотри на EXPLAIN QUERY PLAN",
    difficulty: "junior-plus",
    xp: 100,
    estimatedMinutes: 7,
    levelBadge: "Junior+ · Index",
    tags: ["sql", "CREATE INDEX", "EXPLAIN"],
    kind: "sql-exec",
    scenario:
      "При каждом входе пользователя Go-сервис делает `SELECT id, name FROM users WHERE email = 'bob@go.dev'`. Без индекса БД сканирует всю таблицу (`SCAN users`). Создай обычный индекс `idx_users_email` на колонку `email` в таблице `users` и посмотри, как изменится план `EXPLAIN QUERY PLAN`!",
    requirements: [
      "Напиши `CREATE INDEX idx_users_email ON users (email);` (или `CREATE UNIQUE INDEX ...`).",
      "Раннер проверит `EXPLAIN QUERY PLAN` — вместо `SCAN users` должно появиться `SEARCH users USING INDEX`.",
    ],
    entryFile: "index.sql",
    language: "sql",
    referenceFiles: [
      {
        name: "target_query.sql",
        language: "sql",
        readOnly: true,
        content: `-- Целевой запрос логина:\nSELECT id, name FROM users WHERE email = 'bob@go.dev';\n\n${s4EmailSchema}`,
      },
    ],
    starterCode: `-- Создай индекс на users(email), чтобы ускорить поиск по email!
-- Пример синтаксиса: CREATE INDEX имя_индекса ON таблица (колонка);
`,
    sqlConfig: {
      mode: "index-test",
      schemaSql: s4EmailSchema,
      seedSql: s4EmailSeed,
      explainTargetSql: "SELECT id, name FROM users WHERE email = 'bob@go.dev'",
      explainMustMatch: ["SEARCH\\s+users\\s+USING\\s+INDEX"],
      explainMustNotMatch: ["\\bSCAN\\s+users\\b"],
    },
    hints: [
      {
        level: 1,
        title: "Синтаксис CREATE INDEX",
        content: "`CREATE INDEX idx_users_email ON users (email);` — и планировщик мгновенно перейдёт на B-Tree поиск!",
      },
      {
        level: 2,
        title: "Уникальный индекс",
        content: "Для email в продакшне ещё лучше `CREATE UNIQUE INDEX idx_users_email ON users (email);` — он одновременно и ускоряет поиск, и запрещает дубликаты!",
      },
      {
        level: 3,
        title: "Посмотри вкладку «Результат SQL»",
        content: "После запуска в нижней панели увидишь реальную строку `SEARCH users USING INDEX idx_users_email (email=?)`.",
      },
    ],
    solutionCode: `CREATE UNIQUE INDEX idx_users_email ON users (email);
`,
    solutionExplanation:
      "`CREATE UNIQUE INDEX` на `users(email)` превращает линейное сканирование O(N) в логарифмический поиск O(log N) и защищает от дубликатов почты.",
  },
];
