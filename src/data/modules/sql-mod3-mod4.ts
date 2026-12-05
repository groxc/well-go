import type { CourseModule, CourseTask } from "@/types/course";

export const sqlMod3Mutations: CourseModule = {
  slug: "sql-mutations-pagination",
  courseId: "sql-for-go",
  order: 3,
  title: "SQL для Go · Модуль 3: UPSERT, RETURNING и Keyset-пагинация",
  shortTitle: "UPSERT & Keyset",
  subtitle: "Атомарные мутации без гонок (ON CONFLICT, WHERE stock >= qty) и быстрая пагинация без OFFSET",
  description:
    "Убираем классические race conditions из Go-сервисов с помощью атомарного SQL: `INSERT ... ON CONFLICT DO UPDATE RETURNING`, условного `UPDATE ... WHERE stock >= qty RETURNING` и молниеносной курсорной (Keyset) пагинации вместо медленного `OFFSET`.",
  accent: "amber",
  icon: "table",
  estimatedHours: "2–3 часа",
  skills: [
    "ON CONFLICT DO UPDATE",
    "excluded.* & RETURNING",
    "Keyset Cursor Pagination",
    "Atomic Conditional UPDATE",
    "Замена OFFSET на (ts, id) <",
  ],
  theory: [
    {
      id: "sql-upsert-returning",
      title: "Атомарный UPSERT (ON CONFLICT) и условный UPDATE вместо гонок в Go",
      badge: "Atomicity",
      levelTag: "Concurrency",
      summary:
        "Никогда не делай в Go «сначала `SELECT` → проверил в `if` → потом `INSERT` или `UPDATE`»! Между двумя запросами другая горутина успеет изменить строку. Делай это одной атомарной SQL-инструкцией!",
      paragraphs: [
        "`INSERT INTO daily_stats (service, day, hits) VALUES ($1, $2, $3) ON CONFLICT (service, day) DO UPDATE SET hits = daily_stats.hits + excluded.hits RETURNING service, day, hits` — за 1 сетевой round-trip либо создаёт строку, либо атомарно прибавляет счётчик (`excluded` ссылается на значения, которые мы пытались вставить!), и сразу возвращает итог в Go.",
        "Точно так же работает списание товара со склада или лимита: вместо `SELECT stock` → `if stock >= qty` → `UPDATE stock = stock - qty` пиши ОДИН запрос `UPDATE inventory SET stock = stock - $1 WHERE sku = $2 AND stock >= $1 RETURNING sku, stock`! Если запрос вернул `0` строк (`pgx.ErrNoRows`) — товара не хватило. Ноль race conditions, даже без тяжёлых `Serializable` транзакций!",
      ],
      codeExample: {
        filename: "atomic_mutations.sql",
        language: "sql",
        code: `-- 1. Атомарный Upsert счётчика + мгновенный RETURNING в Go
INSERT INTO daily_stats (service, day, hits)
VALUES ('payments', '2026-02-10', 15)
ON CONFLICT (service, day)
DO UPDATE SET hits = daily_stats.hits + excluded.hits
RETURNING service, day, hits;

-- 2. Атомарное списание со склада (0 гонок!)
UPDATE inventory
SET stock = stock - 3
WHERE sku = 'GPU-4090' AND stock >= 3
RETURNING sku, stock;`,
        caption: "Атомарные UPSERT и условный UPDATE за 1 round-trip без race conditions",
      },
    },
    {
      id: "sql-keyset-pagination",
      title: "Почему OFFSET убивает Postgres и как делать Keyset (Cursor) Pagination",
      badge: "Pagination",
      levelTag: "Highload",
      summary:
        "`SELECT ... ORDER BY created_at DESC LIMIT 20 OFFSET 200000` заставляет Postgres прочитать и выбросить 200 000 строк на каждом запросе! Keyset-пагинация читает ровно 20 строк по индексу за O(log N).",
      paragraphs: [
        "При `OFFSET 200000` время ответа растёт линейно от номера страницы, а при добавлении новых заказов в начало ленты строки начинают дублироваться между страницами.",
        "В **Keyset-пагинации** клиент передаёт курсор последней увиденной записи `(last_created_at, last_id)`, а SQL запрашивает `WHERE (created_at, id) < ($1, $2) ORDER BY created_at DESC, id DESC LIMIT $3` (или эквивалентно `WHERE created_at < $1 OR (created_at = $1 AND id < $2)`). По составному индексу `(created_at DESC, id DESC)` 1-я и 10 000-я страница работают за одинаковые **0.3ms**!",
      ],
    },
  ],
};

const statsSchema = `CREATE TABLE daily_stats (
  service TEXT NOT NULL,
  day TEXT NOT NULL,
  hits INTEGER NOT NULL,
  PRIMARY KEY (service, day)
);`;

const statsSeed = `INSERT INTO daily_stats (service, day, hits) VALUES
  ('auth', '2026-02-10', 100),
  ('payments', '2026-02-10', 42);`;

const feedSchema = `CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  customer TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_orders_feed ON orders (created_at DESC, id DESC);`;

const feedSeed = `INSERT INTO orders (id, customer, created_at) VALUES
  (108, 'UserH', '2026-02-12'),
  (107, 'UserG', '2026-02-10'),
  (106, 'UserF', '2026-02-10'),
  (105, 'UserE', '2026-02-10'), -- курсор: последняя увиденная запись!
  (104, 'UserD', '2026-02-10'),
  (103, 'UserC', '2026-02-09'),
  (102, 'UserB', '2026-02-08'),
  (101, 'UserA', '2026-02-07');`;

const invSchema = `CREATE TABLE inventory (
  sku TEXT PRIMARY KEY,
  stock INTEGER NOT NULL CHECK (stock >= 0)
);`;

const invSeed = `INSERT INTO inventory (sku, stock) VALUES
  ('KEYB-01', 5),
  ('MOUSE-02', 1);`;

export const sqlMod3Tasks: CourseTask[] = [
  {
    id: "s3-upsert-daily-stats",
    courseId: "sql-for-go",
    moduleSlug: "sql-mutations-pagination",
    order: 1,
    title: "Атомарный UPSERT счётчиков (ON CONFLICT + RETURNING)",
    subtitle: "Прибавь hits при конфликте (service, day) и верни обновлённые строки за 1 запрос",
    difficulty: "middle",
    xp: 160,
    estimatedMinutes: 12,
    levelBadge: "SQL · UPSERT",
    tags: ["sql", "UPSERT", "ON CONFLICT", "RETURNING"],
    kind: "sql-exec",
    scenario:
      "Агрегатор телеметрии на Go сбрасывает батч из двух метрик за `'2026-02-10'`: `('payments', '2026-02-10', 18)` (уже есть 42 → должно стать 60!) и `('grpc', '2026-02-10', 25)` (новая строка → вставится с 25!). Напиши один `INSERT ... ON CONFLICT (service, day) DO UPDATE ... RETURNING service, day, hits`.",
    requirements: [
      "Вставь одним `INSERT INTO daily_stats (service, day, hits) VALUES` две строки: `('payments', '2026-02-10', 18)` и `('grpc', '2026-02-10', 25)`.",
      "Добавь `ON CONFLICT (service, day) DO UPDATE SET hits = daily_stats.hits + excluded.hits`.",
      "Добавь `RETURNING service, day, hits`.",
    ],
    entryFile: "query.sql",
    language: "sql",
    referenceFiles: [
      { name: "schema.sql", language: "sql", readOnly: true, content: `${statsSchema}\n\n${statsSeed}` },
    ],
    starterCode: `-- Вставь ('payments', '2026-02-10', 18) и ('grpc', '2026-02-10', 25)
-- При конфликте прибавь excluded.hits и верни service, day, hits через RETURNING!
INSERT INTO daily_stats (service, day, hits)
VALUES
    ('payments', '2026-02-10', 18),
    ('grpc', '2026-02-10', 25);
`,
    sqlConfig: {
      mode: "query",
      schemaSql: statsSchema,
      seedSql: statsSeed,
      orderMatters: false,
      verifyStateSql: "SELECT service, day, hits FROM daily_stats ORDER BY service ASC;",
    },
    hints: [
      {
        level: 1,
        title: "Синтаксис ON CONFLICT",
        content: "После блока `VALUES ...` напиши `ON CONFLICT (service, day) DO UPDATE SET hits = daily_stats.hits + excluded.hits`.",
      },
      {
        level: 2,
        title: "Возврат результата в Go",
        content: "В самом конце добавь `RETURNING service, day, hits;` — тогда `pool.Query` в Go сразу получит обновлённые значения!",
      },
      {
        level: 3,
        title: "Что такое excluded?",
        content: "`excluded` — специальная псевдотаблица Postgres/SQLite со строкой, которую мы пытались вставить.",
      },
    ],
    solutionCode: `INSERT INTO daily_stats (service, day, hits)
VALUES
    ('payments', '2026-02-10', 18),
    ('grpc', '2026-02-10', 25)
ON CONFLICT (service, day)
DO UPDATE SET hits = daily_stats.hits + excluded.hits
RETURNING service, day, hits;
`,
    solutionExplanation:
      "Один батчевый `INSERT ... ON CONFLICT DO UPDATE RETURNING` атомарно обновляет существующие и создаёт новые счётчики без гонок между воркерами.",
  },
  {
    id: "s3-keyset-pagination",
    courseId: "sql-for-go",
    moduleSlug: "sql-mutations-pagination",
    order: 2,
    title: "Keyset-пагинация ленты заказов без OFFSET",
    subtitle: "Выбери следующую страницу из 3 заказов после курсора ('2026-02-10', 105) по индексу",
    difficulty: "middle-plus",
    xp: 170,
    estimatedMinutes: 12,
    levelBadge: "SQL · Keyset",
    tags: ["sql", "pagination", "cursor", "keyset", "index"],
    kind: "sql-exec",
    scenario:
      "Пользователь пролистал ленту заказов до записи `(created_at = '2026-02-10', id = 105)`. Заметь: на дату `'2026-02-10'` есть ещё заказ `id = 104`, который должен попасть на следующую страницу, а `106` и `107` уже были показаны! Напиши Keyset-запрос **без `OFFSET`**, который вернёт ровно следующие **3 заказа** в порядке `created_at DESC, id DESC`.",
    requirements: [
      "Верни колонки `id`, `customer`, `created_at`.",
      "Используй кортежное сравнение `WHERE (created_at, id) < ('2026-02-10', 105)` (или `created_at < '2026-02-10' OR (created_at = '2026-02-10' AND id < 105)`).",
      "НЕ используй `OFFSET`!",
      "Отсортируй `ORDER BY created_at DESC, id DESC` и ограничь `LIMIT 3`.",
    ],
    entryFile: "query.sql",
    language: "sql",
    referenceFiles: [
      { name: "schema.sql", language: "sql", readOnly: true, content: `${feedSchema}\n\n${feedSeed}` },
    ],
    starterCode: `-- Верни 3 следующих заказа после курсора (created_at='2026-02-10', id=105)
-- Строго БЕЗ OFFSET! Колонки: id, customer, created_at
SELECT id, customer, created_at
FROM orders
ORDER BY created_at DESC, id DESC
LIMIT 3;
`,
    sqlConfig: {
      mode: "query",
      schemaSql: feedSchema,
      seedSql: feedSeed,
      orderMatters: true,
    },
    staticChecks: [
      {
        id: "no-offset",
        name: "Отсутствие медленного OFFSET",
        description: "Используется курсорная Keyset-пагинация",
        mustNotMatch: ["\\bOFFSET\\b"],
        failureHint: "Убери OFFSET! Используй `WHERE (created_at, id) < ('2026-02-10', 105)`.",
      },
    ],
    hints: [
      {
        level: 1,
        title: "Почему нельзя только created_at < '2026-02-10'",
        content: "Если написать только `created_at < '2026-02-10'`, ты пропустишь заказ `id = 104`, у которого дата тоже `'2026-02-10'`!",
      },
      {
        level: 2,
        title: "Row-Value Comparison",
        content: "И PostgreSQL, и SQLite поддерживают изящное сравнение кортежей: `WHERE (created_at, id) < ('2026-02-10', 105)`!",
      },
      {
        level: 3,
        title: "Ожидаемый результат",
        content: "Должны вернуться заказы с id `104`, `103`, `102` ровно в этом порядке.",
      },
    ],
    solutionCode: `SELECT id, customer, created_at
FROM orders
WHERE (created_at, id) < ('2026-02-10', 105)
ORDER BY created_at DESC, id DESC
LIMIT 3;
`,
    solutionExplanation:
      "Кортежное сравнение `(created_at, id) < ($1, $2)` работает по составному B-Tree индексу `(created_at DESC, id DESC)` за O(log N) на любой глубине ленты.",
  },
  {
    id: "s3-atomic-stock-decrement",
    courseId: "sql-for-go",
    moduleSlug: "sql-mutations-pagination",
    order: 3,
    title: "Атомарное списание со склада (UPDATE + WHERE stock >= qty)",
    subtitle: "Спиши 3 единицы KEYB-01 одним защищённым UPDATE и верни остаток через RETURNING",
    difficulty: "middle",
    xp: 150,
    estimatedMinutes: 10,
    levelBadge: "SQL · Atomic Update",
    tags: ["sql", "UPDATE", "RETURNING", "concurrency"],
    kind: "sql-exec",
    scenario:
      "Во время распродажи 200 горутин одновременно пытаются купить клавиатуру `'KEYB-01'` (сейчас на складе 5 штук). Напиши ОДИН атомарный `UPDATE`, который списывает `3` штуки с `'KEYB-01'` **только при условии `stock >= 3`** и возвращает `sku, stock` через `RETURNING`.",
    requirements: [
      "Выполни `UPDATE inventory SET stock = stock - 3 WHERE sku = 'KEYB-01' AND stock >= 3 RETURNING sku, stock`.",
      "В `WHERE` обязательно должна быть проверка `stock >= 3` (защита от overselling).",
      "Обязательно используй `RETURNING sku, stock`.",
    ],
    entryFile: "query.sql",
    language: "sql",
    referenceFiles: [
      { name: "schema.sql", language: "sql", readOnly: true, content: `${invSchema}\n\n${invSeed}` },
    ],
    starterCode: `-- Атомарно спиши 3 шт 'KEYB-01', только если stock >= 3, и верни sku, stock
UPDATE inventory
SET stock = stock - 3
WHERE sku = 'KEYB-01';
`,
    sqlConfig: {
      mode: "query",
      schemaSql: invSchema,
      seedSql: invSeed,
      orderMatters: true,
      verifyStateSql: "SELECT sku, stock FROM inventory ORDER BY sku ASC;",
    },
    staticChecks: [
      {
        id: "has-stock-guard",
        name: "Атомарная проверка stock >= 3 в WHERE",
        description: "Исключает overselling при конкурентных запросах",
        mustMatch: ["stock\\s*>=\\s*3", "\\bRETURNING\\b"],
        failureHint: "Добавь `AND stock >= 3` в WHERE и `RETURNING sku, stock`!",
      },
    ],
    hints: [
      {
        level: 1,
        title: "Зачем проверка в WHERE",
        content: "PostgreSQL берёт row-level блокировку на строку при `UPDATE`, перепроверяет `WHERE stock >= 3` на актуальной версии строки и гарантирует отсутствие гонки!",
      },
      {
        level: 2,
        title: "RETURNING",
        content: "В конце добавь `RETURNING sku, stock;` — в Go сканируй через `QueryRow(...).Scan(&sku, &stock)`, а `pgx.ErrNoRows` будет означать «товара не хватило»!",
      },
      {
        level: 3,
        title: "Финальный запрос",
        content: "`UPDATE inventory SET stock = stock - 3 WHERE sku = 'KEYB-01' AND stock >= 3 RETURNING sku, stock;`.",
      },
    ],
    solutionCode: `UPDATE inventory
SET stock = stock - 3
WHERE sku = 'KEYB-01'
  AND stock >= 3
RETURNING sku, stock;
`,
    solutionExplanation:
      "Одиночный условный `UPDATE ... RETURNING` быстрее, проще и надёжнее, чем ручной `SELECT FOR UPDATE` + `if` + `UPDATE` в Go.",
  },
];

// ============================================================================
// SQL MODULE 4: INDEXES & EXPLAIN
// ============================================================================
export const sqlMod4Indexes: CourseModule = {
  slug: "sql-indexes-explain",
  courseId: "sql-for-go",
  order: 4,
  title: "SQL для Go · Модуль 4: Индексы B-Tree, Partial & EXPLAIN",
  shortTitle: "Индексы & EXPLAIN",
  subtitle: "Правило левого префикса (Equality → Range), Partial Indexes для очередей и SARGable SQL",
  description:
    "Учимся ускорять запросы из Go с 800ms до 0.5ms. Разбираем составные B-Tree индексы, почему порядок колонок решает всё, как Partial Index уменьшает размер индекса в 100 раз и какие выражения в WHERE «убивают» любой индекс.",
  accent: "violet",
  icon: "table",
  estimatedHours: "3–4 часа",
  skills: [
    "Composite B-Tree (Equality→Range)",
    "Partial Indexes (WHERE)",
    "Covering Index (INCLUDE)",
    "SARGable Queries",
    "EXPLAIN (ANALYZE, BUFFERS)",
  ],
  theory: [
    {
      id: "sql-composite-and-partial",
      title: "Составные B-Tree индексы (Equality → Range) и Partial Indexes",
      badge: "B-Tree",
      levelTag: "Performance",
      summary:
        "Индекс `(a, b, c)` — это отсортированный телефонный справочник сначала по `a`, внутри по `b`, внутри по `c`. Ставь колонки со строгим равенством `=` ПЕРВЫМИ, а диапазоны (`>`, `<`, `BETWEEN`) и `ORDER BY` — ПОСЛЕДНИМИ!",
      paragraphs: [
        "Для запроса `WHERE user_id = $1 AND status = $2 ORDER BY created_at DESC LIMIT 20` идеальный индекс — **`(user_id, status, created_at DESC)`**. Если поставить `created_at` первым — БД придётся перебирать все заказы всех пользователей!",
        "**Partial Index (`CREATE INDEX ... WHERE status = 'pending'`)** — секретное оружие для таблиц очередей/Outbox. В таблице `jobs` может быть 50 млн завершённых задач (`done`) и всего 500 активных (`pending`). Обычный индекс весит 2 ГБ, а Partial Index `WHERE status = 'pending'` весит 40 КБ и целиком лежит в RAM!",
        "**SARGable (Search ARGument ABLE) запросы**: НИКОГДА не оборачивай индексированную колонку в функцию или арифметику (`WHERE SUBSTR(created_at, 1, 7) = '2026-02'` или `WHERE amount * 2 > 1000`)! Планировщик не сможет использовать B-Tree индекс и свалится в медленный `Seq Scan`. Всегда переноси вычисления на правую сторону: `WHERE created_at >= '2026-02-01' AND created_at < '2026-03-01'` и `WHERE amount > 500`!",
      ],
      antiPattern: {
        title: "Функция на колонке в WHERE полностью отключает B-Tree индекс",
        badCode: `-- Seq Scan по всей таблице! Индекс по created_at НЕ работает:
SELECT id, amount FROM orders
WHERE SUBSTR(created_at, 1, 7) = '2026-02'
  AND amount * 2 > 1000;`,
        goodCode: `-- SARGable диапазон -> мгновенный Index Range Scan!
SELECT id, amount FROM orders
WHERE created_at >= '2026-02-01'
  AND created_at <  '2026-03-01'
  AND amount > 500;`,
        explanation:
          "Как только колонка оказывается «чистой» слева от оператора сравнения, B-Tree планировщик сразу прыгает в нужный диапазон за O(log N).",
      },
    },
  ],
};

const idxOrdersSchema = `CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL,
  status TEXT NOT NULL,
  amount INTEGER NOT NULL,
  created_at TEXT NOT NULL
);`;

const idxOrdersSeed = `INSERT INTO orders (id, user_id, status, amount, created_at) VALUES
  (1, 10, 'paid', 500, '2026-02-01'),
  (2, 10, 'paid', 900, '2026-02-05'),
  (3, 10, 'canceled', 300, '2026-02-06'),
  (4, 20, 'paid', 1200, '2026-02-07');`;

const idxJobsSchema = `CREATE TABLE outbox_jobs (
  id INTEGER PRIMARY KEY,
  status TEXT NOT NULL,
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL
);`;

const idxJobsSeed = `INSERT INTO outbox_jobs (id, status, payload, created_at) VALUES
  (1, 'done', '{}', '2026-01-01'),
  (2, 'done', '{}', '2026-01-02'),
  (3, 'pending', '{"id":3}', '2026-02-10'),
  (4, 'pending', '{"id":4}', '2026-02-11');`;

const sargSchema = `CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  amount INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_orders_created_at ON orders (created_at);`;

const sargSeed = `INSERT INTO orders (id, amount, created_at) VALUES
  (1, 300,  '2026-01-25'),
  (2, 400,  '2026-02-01'),
  (3, 600,  '2026-02-05'),
  (4, 1500, '2026-02-18'),
  (5, 2000, '2026-03-01');`;

export const sqlMod4Tasks: CourseTask[] = [
  {
    id: "s4-composite-index",
    courseId: "sql-for-go",
    moduleSlug: "sql-indexes-explain",
    order: 1,
    title: "Составной B-Tree индекс под медленный запрос",
    subtitle: "Замени SCAN orders на SEARCH USING INDEX через правильный порядок колонок",
    difficulty: "middle-plus",
    xp: 180,
    estimatedMinutes: 12,
    levelBadge: "SQL · EXPLAIN",
    tags: ["sql", "CREATE INDEX", "B-Tree", "EXPLAIN"],
    kind: "sql-exec",
    scenario:
      "В Go-сервисе тормозит самый частый запрос личного кабинета:\n`SELECT id, amount, created_at FROM orders WHERE user_id = 10 AND status = 'paid' ORDER BY created_at DESC LIMIT 20;`\nСейчас `EXPLAIN QUERY PLAN` показывает медленный `SCAN orders` + `USE TEMP B-TREE FOR ORDER BY`! Создай ОДИН оптимальный составной индекс (правило Equality → Sort!), чтобы планировщик использовал `SEARCH orders USING INDEX` БЕЗ временной сортировки!",
    requirements: [
      "Напиши `CREATE INDEX idx_orders_user_status_created ON orders (user_id, status, created_at DESC);`.",
      "Наш раннер реально выполнит `EXPLAIN QUERY PLAN` на целевом запросе и проверит наличие `SEARCH orders USING INDEX` и отсутствие `USE TEMP B-TREE FOR ORDER BY`!",
    ],
    entryFile: "index.sql",
    language: "sql",
    referenceFiles: [
      {
        name: "target_query.sql",
        language: "sql",
        readOnly: true,
        content: `-- Целевой запрос, который нужно ускорить:\nSELECT id, amount, created_at\nFROM orders\nWHERE user_id = 10\n  AND status = 'paid'\nORDER BY created_at DESC\nLIMIT 20;\n\n-- Таблица:\n${idxOrdersSchema}`,
      },
    ],
    starterCode: `-- Создай оптимальный составной индекс на таблицу orders
-- Правило: сначала колонки с '=' (Equality), потом ORDER BY!
CREATE INDEX idx_orders_user_status_created ON orders (created_at);
`,
    sqlConfig: {
      mode: "index-test",
      schemaSql: idxOrdersSchema,
      seedSql: idxOrdersSeed,
      explainTargetSql:
        "SELECT id, amount, created_at FROM orders WHERE user_id = 10 AND status = 'paid' ORDER BY created_at DESC LIMIT 20",
      explainMustMatch: ["SEARCH\\s+orders\\s+USING\\s+INDEX"],
      explainMustNotMatch: ["TEMP\\s+B-TREE", "\\bSCAN\\s+orders\\b"],
    },
    hints: [
      {
        level: 1,
        title: "Почему индекс только по (created_at) не помогает",
        content: "Сначала в `WHERE` стоят два жёстких равенства `user_id = 10` и `status = 'paid'`. Они ОБЯЗАНЫ идти первыми в индексе!",
      },
      {
        level: 2,
        title: "Убираем TEMP B-TREE FOR ORDER BY",
        content: "Добавь третьей колонкой `created_at DESC` — тогда строки внутри `(user_id, status)` уже лежат в нужном порядке сортировки!",
      },
      {
        level: 3,
        title: "Готовая команда",
        content: "`CREATE INDEX idx_orders_user_status_created ON orders (user_id, status, created_at DESC);`.",
      },
    ],
    solutionCode: `CREATE INDEX idx_orders_user_status_created
ON orders (user_id, status, created_at DESC);
`,
    solutionExplanation:
      "Составной индекс `(user_id, status, created_at DESC)` мгновенно находит нужную партицию и читает первые 20 строк уже отсортированными — без `SCAN` и без `TEMP B-TREE`.",
  },
  {
    id: "s4-partial-index-queue",
    courseId: "sql-for-go",
    moduleSlug: "sql-indexes-explain",
    order: 2,
    title: "Partial Index для Outbox-очереди воркеров",
    subtitle: "Индексируй только status = 'pending', чтобы индекс был в 100 раз меньше и быстрее",
    difficulty: "senior",
    xp: 190,
    estimatedMinutes: 12,
    levelBadge: "SQL · Partial Index",
    tags: ["sql", "partial-index", "outbox", "EXPLAIN"],
    kind: "sql-exec",
    scenario:
      "В таблице `outbox_jobs` 99.9% строк имеют `status = 'done'`, а Go-воркеры каждую секунду выполняют:\n`SELECT id, payload FROM outbox_jobs WHERE status = 'pending' ORDER BY created_at ASC LIMIT 50;`\nСоздай **частичный индекс (Partial Index)** по `(created_at)` с предикатом `WHERE status = 'pending'`, и проверь в `EXPLAIN QUERY PLAN`, что планировщик подхватил именно его!",
    requirements: [
      "Создай индекс `CREATE INDEX idx_outbox_pending ON outbox_jobs (created_at) WHERE status = 'pending';`.",
      "План выполнения `EXPLAIN QUERY PLAN` должен показать `USING INDEX idx_outbox_pending` (и никаких `SCAN outbox_jobs` / `TEMP B-TREE`)!",
    ],
    entryFile: "index.sql",
    language: "sql",
    referenceFiles: [
      {
        name: "target_query.sql",
        language: "sql",
        readOnly: true,
        content: `-- Запрос Go-воркера:\nSELECT id, payload\nFROM outbox_jobs\nWHERE status = 'pending'\nORDER BY created_at ASC\nLIMIT 50;\n\n${idxJobsSchema}`,
      },
    ],
    starterCode: `-- Создай Partial Index только для строк WHERE status = 'pending'!
CREATE INDEX idx_outbox_pending ON outbox_jobs (id);
`,
    sqlConfig: {
      mode: "index-test",
      schemaSql: idxJobsSchema,
      seedSql: idxJobsSeed,
      explainTargetSql:
        "SELECT id, payload FROM outbox_jobs WHERE status = 'pending' ORDER BY created_at ASC LIMIT 50",
      explainMustMatch: ["USING\\s+INDEX"],
      explainMustNotMatch: ["TEMP\\s+B-TREE"],
    },
    staticChecks: [
      {
        id: "partial-where-pending",
        name: "Предикат WHERE status = 'pending' в Partial Index",
        description: "Индекс включает только необработанные задачи",
        mustMatch: ["CREATE\\s+INDEX[\\s\\S]+WHERE\\s+status\\s*=\\s*'pending'"],
        failureHint: "Добавь `WHERE status = 'pending'` в конец `CREATE INDEX`!",
      },
    ],
    hints: [
      {
        level: 1,
        title: "Колонка индекса",
        content: "Поскольку `status = 'pending'` уже зафиксирован предикатом `WHERE`, главной колонкой индекса для сортировки выступает `(created_at)`!",
      },
      {
        level: 2,
        title: "Синтаксис Partial Index",
        content: "`CREATE INDEX idx_outbox_pending ON outbox_jobs (created_at) WHERE status = 'pending';`.",
      },
      {
        level: 3,
        title: "Почему это круто в Postgres",
        content: "Когда воркер переводит задачу в `'done'`, она автоматически выбывает из частичного индекса — индекс остаётся крошечным годами!",
      },
    ],
    solutionCode: `CREATE INDEX idx_outbox_pending
ON outbox_jobs (created_at)
WHERE status = 'pending';
`,
    solutionExplanation:
      "Частичный индекс по `(created_at) WHERE status = 'pending'` идеально обслуживает `ORDER BY created_at LIMIT 50` и не тратит ни байта на миллионы уже выполненных задач.",
  },
  {
    id: "s4-sargable-query-fix",
    courseId: "sql-for-go",
    moduleSlug: "sql-indexes-explain",
    order: 3,
    title: "SARGable Рефакторинг: Почини запрос-убийцу индекса",
    subtitle: "Убери SUBSTR(created_at) и арифметику над колонкой, чтобы вернуть Index Range Scan",
    difficulty: "senior",
    xp: 200,
    estimatedMinutes: 14,
    levelBadge: "SQL · SARGable",
    tags: ["sql", "SARGable", "EXPLAIN", "optimization"],
    kind: "sql-exec",
    scenario:
      "В таблице `orders` уже есть отличный индекс `idx_orders_created_at ON orders (created_at)`. Но разработчик написал:\n`WHERE SUBSTR(created_at, 1, 7) = '2026-02' AND amount * 2 > 1000`\n— и индекс **перестал работать** (`SCAN orders`)! Перепиши запрос в SARGable-форму так, чтобы результат был точно тем же, но `EXPLAIN QUERY PLAN` показал `SEARCH orders USING INDEX idx_orders_created_at`!",
    requirements: [
      "Верни колонки `id`, `amount`, `created_at` заказов за февраль 2026 (`'2026-02-01' <= created_at < '2026-03-01'`) с `amount > 500`.",
      "Убери `SUBSTR(...)` и `amount * 2` — сделай запрос SARGable!",
      "Отсортируй по `created_at ASC, id ASC`.",
      "Наш раннер проверит и совпадение строк, И `EXPLAIN QUERY PLAN` (`SEARCH orders USING INDEX idx_orders_created_at`)!",
    ],
    entryFile: "query.sql",
    language: "sql",
    referenceFiles: [
      { name: "schema.sql", language: "sql", readOnly: true, content: `${sargSchema}\n\n${sargSeed}` },
    ],
    starterCode: `-- МЕДЛЕННЫЙ ЗАПРОС (делает SCAN orders вместо использования idx_orders_created_at!):
-- Перепиши его в SARGable-форму!
SELECT id, amount, created_at
FROM orders
WHERE SUBSTR(created_at, 1, 7) = '2026-02'
  AND amount * 2 > 1000
ORDER BY created_at ASC, id ASC;
`,
    sqlConfig: {
      mode: "query",
      schemaSql: sargSchema,
      seedSql: sargSeed,
      orderMatters: true,
      explainMustMatch: ["SEARCH\\s+orders\\s+USING\\s+INDEX\\s+idx_orders_created_at"],
      explainMustNotMatch: ["\\bSCAN\\s+orders\\b"],
    },
    staticChecks: [
      {
        id: "no-substr",
        name: "Отсутствие функции SUBSTR на индексированной колонке",
        description: "Колонка created_at используется напрямую в диапазоне",
        mustNotMatch: ["\\bSUBSTR\\s*\\(", "amount\\s*\\*"],
        failureHint: "Убери SUBSTR(created_at, ...) и amount * 2 — используй диапазоны >= / < и amount > 500!",
      },
    ],
    hints: [
      {
        level: 1,
        title: "Замена SUBSTR на полуоткрытый интервал",
        content: "Февраль 2026 года — это всегда `created_at >= '2026-02-01' AND created_at < '2026-03-01'` (работает даже если в строке есть время `T14:22:00Z` и не зависит от 28/29 дней в феврале!).",
      },
      {
        level: 2,
        title: "Упрощение amount * 2 > 1000",
        content: "Перенеси константу вправо: `amount > 500`.",
      },
      {
        level: 3,
        title: "Проверка плана",
        content: "После запуска проверь вкладку «Тесты» — там появится реальный `EXPLAIN QUERY PLAN`!",
      },
    ],
    solutionCode: `SELECT id, amount, created_at
FROM orders
WHERE created_at >= '2026-02-01'
  AND created_at < '2026-03-01'
  AND amount > 500
ORDER BY created_at ASC, id ASC;
`,
    solutionExplanation:
      "Полуоткрытый интервал `>= '2026-02-01' AND < '2026-03-01'` позволяет планировщику сделать мгновенный B-Tree Index Range Scan по `idx_orders_created_at`.",
  },
];
