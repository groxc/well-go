import type { CourseModule, CourseTask } from "@/types/course";

export const sqlMod1Joins: CourseModule = {
  slug: "sql-joins-modeling",
  courseId: "sql-for-go",
  order: 1,
  title: "SQL для Go · Модуль 1: Схемы, Констрейнты и JOIN без ловушек",
  shortTitle: "Схемы & JOIN",
  subtitle: "Правильные типы под Go-структуры, CHECK/UNIQUE/FK, ловушки LEFT JOIN и NOT IN с NULL",
  description:
    "Проектируем таблицы так, чтобы Go-код не захлёбывался в sql.Null*, разбираем самую частую ошибку продакшна с фильтрацией LEFT JOIN в WHERE, учимся заменять опасный NOT IN на NOT EXISTS и строить надёжные аналитические агрегации.",
  accent: "blue",
  icon: "table",
  estimatedHours: "3–4 часа",
  skills: [
    "DDL: CHECK / UNIQUE / FK",
    "LEFT JOIN ON vs WHERE",
    "COALESCE для Go structs",
    "NOT EXISTS vs NOT IN (NULL)",
    "GROUP BY + HAVING + FILTER",
  ],
  theory: [
    {
      id: "sql-schema-for-go",
      title: "Проектирование таблиц под Go: типы, NOT NULL и защита на уровне БД",
      badge: "DDL & Types",
      levelTag: "SQL for Go",
      summary:
        "Хорошая схема БД снимает 50% проверок с Go-кода: констрейнты `NOT NULL`, `CHECK`, `UNIQUE` и `FOREIGN KEY` работают атомарно даже при 100 параллельных подах микросервиса.",
      paragraphs: [
        "В PostgreSQL всегда выбирай `BIGINT` (`int64` в Go) для ID и денег в минорных единицах (копейки/центы — никогда `FLOAT`/`REAL`!), `TIMESTAMPTZ` (`time.Time` в UTC) вместо `TIMESTAMP`, и `TEXT` вместо `VARCHAR(255)` (в Postgres у `TEXT` и `VARCHAR` одинаковая скорость, а ограничение длины лучше задавать через `CHECK (length(name) <= 120)`).",
        "Правило `NOT NULL` по умолчанию: каждая nullable-колонка заставляет тебя в Go использовать `*string` или `sql.NullString` и проверять `.Valid`. Если у поля есть разумный дефолт (`status TEXT NOT NULL DEFAULT 'pending'`, `note TEXT NOT NULL DEFAULT ''`), ставь `NOT NULL` — сканирование в Go-структуры станет в разы чище!",
        "Бизнес-инварианты вроде «баланс не может уйти в минус» или «сумма перевода > 0» всегда дублируй в БД через `CHECK (balance >= 0)`. Даже если в Go-сервисе проскочит баг или гонка — БД физически не даст испортить деньги.",
      ],
      codeExample: {
        filename: "wallets_schema.sql",
        language: "sql",
        code: `CREATE TABLE wallets (
    id         BIGINT PRIMARY KEY,
    owner_id   BIGINT NOT NULL,
    currency   TEXT   NOT NULL CHECK (currency IN ('RUB', 'USD', 'EUR')),
    balance    BIGINT NOT NULL DEFAULT 0 CHECK (balance >= 0),
    created_at TEXT   NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE transfers (
    id              BIGINT PRIMARY KEY,
    idempotency_key TEXT   NOT NULL UNIQUE,
    from_wallet_id  BIGINT NOT NULL REFERENCES wallets(id),
    to_wallet_id    BIGINT NOT NULL REFERENCES wallets(id),
    amount          BIGINT NOT NULL CHECK (amount > 0),
    CHECK (from_wallet_id <> to_wallet_id)
);`,
        caption: "Инварианты кошелька на уровне СУБД: баланс >= 0, сумма > 0, уникальность idempotency_key, запрет перевода самому себе",
      },
    },
    {
      id: "sql-left-join-and-nulls",
      title: "Ловушки LEFT JOIN, COALESCE и почему NOT IN ломается на NULL",
      badge: "Joins & NULL",
      levelTag: "Gotchas",
      summary:
        "Две ошибки, которые регулярно ломают отчёты в продакшне: условие по правой таблице внутри `WHERE` (превращает `LEFT JOIN` в `INNER JOIN`) и `NOT IN` по подзапросу, в котором попался хотя бы один `NULL`.",
      paragraphs: [
        "Если ты пишешь `FROM users u LEFT JOIN orders o ON o.user_id = u.id WHERE o.status = 'paid'`, то для юзеров без заказов `o.status` равен `NULL`, а `NULL = 'paid'` даёт `UNKNOWN` — и `WHERE` молча выкидывает всех юзеров без заказов! Фильтр по правой таблице ОБЯЗАН стоять в условии `ON`: `LEFT JOIN orders o ON o.user_id = u.id AND o.status = 'paid'`.",
        "Второй «убийца»: `SUM(o.amount)` для юзера без заказов вернёт `NULL` — и `rows.Scan(&total)` в Go упадёт с ошибкой конвертации `NULL` в `int64`! Всегда оборачивай агрегаты в `COALESCE(SUM(o.amount), 0)` — тогда Go гарантированно получит `0`.",
        "Третий баг — `WHERE u.id NOT IN (SELECT user_id FROM bans)`. Если в таблице `bans` хотя бы в одной строке `user_id IS NULL`, то `x NOT IN (1, 2, NULL)` превращается в `x != 1 AND x != 2 AND x != NULL` → всегда `UNKNOWN` → запрос вернёт **0 строк**! Всегда используй `WHERE NOT EXISTS (SELECT 1 FROM bans b WHERE b.user_id = u.id)` — он и безопасен к `NULL`, и лучше оптимизируется в Anti-Join!",
      ],
      antiPattern: {
        title: "Фильтр правой таблицы в WHERE убивает LEFT JOIN",
        badCode: `-- БАГ: клиенты с 0 оплаченных заказов пропадут из результата!
SELECT u.name, SUM(o.amount) AS total
FROM users u
LEFT JOIN orders o ON o.user_id = u.id
WHERE o.status = 'paid'
GROUP BY u.id, u.name;`,
        goodCode: `-- ВЕРНО: фильтр в ON сохраняет всех юзеров, COALESCE спасает Go Scan от NULL
SELECT u.name, COALESCE(SUM(o.amount), 0) AS total
FROM users u
LEFT JOIN orders o ON o.user_id = u.id AND o.status = 'paid'
GROUP BY u.id, u.name;`,
        explanation:
          "Условие в `ON` отсеивает неоплаченные заказы ДО соединения строк, поэтому пользователи без оплат остаются в выдаче с `total = 0`.",
      },
    },
  ],
};

const ltvSchema = `CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL
);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  status TEXT NOT NULL,
  amount INTEGER NOT NULL
);`;

const ltvSeed = `INSERT INTO users (id, name) VALUES
  (1, 'Alice'),
  (2, 'Bob'),
  (3, 'Carol'),
  (4, 'Dave');

INSERT INTO orders (id, user_id, status, amount) VALUES
  (10, 1, 'paid', 5000),
  (11, 1, 'paid', 3000),
  (12, 1, 'canceled', 9000),
  (13, 2, 'canceled', 2000),
  (14, 3, 'paid', 12000);`;

const orphanSchema = `CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL
);

CREATE TABLE payments (
  id INTEGER PRIMARY KEY,
  user_id INTEGER, -- ВНИМАНИЕ: бывают анонимные платежи с user_id IS NULL!
  status TEXT NOT NULL,
  amount INTEGER NOT NULL
);`;

const orphanSeed = `INSERT INTO users (id, email) VALUES
  (1, 'alice@go.dev'),
  (2, 'bob@go.dev'),
  (3, 'carol@go.dev'),
  (4, 'dave@go.dev');

INSERT INTO payments (id, user_id, status, amount) VALUES
  (1, 1, 'succeeded', 1000),
  (2, 2, 'failed', 500),
  (3, NULL, 'succeeded', 9999), -- ловушка для NOT IN!
  (4, 3, 'succeeded', 2500);`;

const catSchema = `CREATE TABLE products (
  id INTEGER PRIMARY KEY,
  category TEXT NOT NULL,
  title TEXT NOT NULL
);

CREATE TABLE order_items (
  id INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id),
  status TEXT NOT NULL,
  qty INTEGER NOT NULL,
  unit_price INTEGER NOT NULL
);`;

const catSeed = `INSERT INTO products (id, category, title) VALUES
  (1, 'books', 'Go Programming'),
  (2, 'books', 'Postgres Internals'),
  (3, 'hardware', 'Mechanical Keyboard'),
  (4, 'courses', 'gRPC Mastery'),
  (5, 'courses', 'SQL Deep Dive'),
  (6, 'merch', 'Gopher Mug'),
  (7, 'merch', 'Gopher Sticker');

INSERT INTO order_items (id, product_id, status, qty, unit_price) VALUES
  (1, 1, 'paid', 2, 4000),
  (2, 2, 'paid', 1, 5000),
  (3, 3, 'paid', 3, 9000),      -- только 1 уникальный товар в hardware!
  (4, 4, 'paid', 2, 10000),
  (5, 5, 'paid', 1, 8000),
  (6, 5, 'refunded', 5, 8000),  -- возврат, не считать!
  (7, 6, 'paid', 1, 1500),
  (8, 7, 'paid', 2, 500);       -- выручка merch = 2500 <= 10000`;

export const sqlMod1Tasks: CourseTask[] = [
  {
    id: "s1-left-join-ltv",
    courseId: "sql-for-go",
    moduleSlug: "sql-joins-modeling",
    order: 1,
    title: "Аналитика LTV: LEFT JOIN + COALESCE без потери клиентов",
    subtitle: "Посчитай paid_orders и total_spent для каждого юзера (включая 0) безопасно для Go Scan",
    difficulty: "middle",
    xp: 140,
    estimatedMinutes: 10,
    levelBadge: "SQL · JOIN",
    tags: ["sql", "LEFT JOIN", "COALESCE", "GROUP BY"],
    kind: "sql-exec",
    scenario:
      "Для дашборда в Go-сервисе нужен один SQL-запрос, который вернёт КАЖДОГО пользователя из `users` (даже если у него нет оплаченных заказов или были только отменённые `canceled`!). Посчитай число оплаченных заказов (`paid_orders`) и общую сумму оплат (`total_spent`) так, чтобы не было `NULL` (иначе `Scan(&int64)` в Go упадёт).",
    requirements: [
      "Верни колонки строго с именами: `user_id`, `name`, `paid_orders`, `total_spent`.",
      "Учитывай ТОЛЬКО заказы со статусом `status = 'paid'` (не забудь положить это условие в `ON`, а не в `WHERE`!).",
      "Пользователи без оплаченных заказов (Bob и Dave) ДОЛЖНЫ присутствовать с `paid_orders = 0` и `total_spent = 0` (используй `COUNT(o.id)` и `COALESCE(SUM(o.amount), 0)`).",
      "Отсортируй результат по `total_spent DESC, user_id ASC`.",
    ],
    entryFile: "query.sql",
    language: "sql",
    referenceFiles: [
      {
        name: "schema.sql",
        language: "sql",
        readOnly: true,
        content: `-- Таблицы и тестовые данные:\n${ltvSchema}\n\n${ltvSeed}`,
      },
    ],
    starterCode: `-- Верни: user_id, name, paid_orders, total_spent
-- Внимание: не потеряй пользователей без оплаченных заказов и избегай NULL!
SELECT
    u.id AS user_id,
    u.name
FROM users u;
`,
    sqlConfig: {
      mode: "query",
      schemaSql: ltvSchema,
      seedSql: ltvSeed,
      orderMatters: true,
    },
    hints: [
      {
        level: 1,
        title: "Фильтр в ON, а не в WHERE",
        content:
          "Присоединяй заказы так: `LEFT JOIN orders o ON o.user_id = u.id AND o.status = 'paid'`. Тогда Bob (у которого только `canceled`) и Dave (0 заказов) не отбросятся!",
      },
      {
        level: 2,
        title: "COUNT(o.id) вместо COUNT(*)",
        content:
          "`COUNT(*)` посчитает строку `LEFT JOIN` как `1`, даже если заказа нет! А `COUNT(o.id)` считает только не-NULL `o.id`, поэтому честно вернёт `0`.",
      },
      {
        level: 3,
        title: "COALESCE для суммы",
        content:
          "Заверни сумму в `COALESCE(SUM(o.amount), 0) AS total_spent` и добавь `GROUP BY u.id, u.name ORDER BY total_spent DESC, u.id ASC`.",
      },
    ],
    solutionCode: `SELECT
    u.id AS user_id,
    u.name,
    COUNT(o.id) AS paid_orders,
    COALESCE(SUM(o.amount), 0) AS total_spent
FROM users u
LEFT JOIN orders o
    ON o.user_id = u.id
   AND o.status = 'paid'
GROUP BY u.id, u.name
ORDER BY total_spent DESC, u.id ASC;
`,
    solutionExplanation:
      "Условие `o.status = 'paid'` внутри `ON` сохраняет всех пользователей, `COUNT(o.id)` корректно даёт 0 для пустых групп, а `COALESCE` гарантирует `int64` без `NULL` при сканировании в Go.",
  },
  {
    id: "s1-not-exists-null-trap",
    courseId: "sql-for-go",
    moduleSlug: "sql-joins-modeling",
    order: 2,
    title: "Ловушка NULL в NOT IN: Поиск пользователей без оплат",
    subtitle: "Обойди баг с NULL в таблице payments через NOT EXISTS (Anti-Join)",
    difficulty: "middle",
    xp: 140,
    estimatedMinutes: 10,
    levelBadge: "SQL · Anti-Join",
    tags: ["sql", "NOT EXISTS", "NULL-trap", "anti-join"],
    kind: "sql-exec",
    scenario:
      "Маркетингу нужен список пользователей, у которых НЕТ НИ ОДНОГО успешного платежа (`status = 'succeeded'`). Загляни в `schema.sql`: в таблице `payments` есть анонимный платёж с `user_id = NULL`! Если написать `WHERE id NOT IN (SELECT user_id FROM payments WHERE status = 'succeeded')`, запрос вернёт **0 строк** из-за трёхзначной логики SQL! Реши задачу правильно через `NOT EXISTS`.",
    requirements: [
      "Верни колонки `id`, `email` всех пользователей из `users`, у которых нет платежа со статусом `'succeeded'`.",
      "Обязательно используй `NOT EXISTS` (без `NOT IN`!).",
      "Отсортируй результат по `id ASC`.",
    ],
    entryFile: "query.sql",
    language: "sql",
    referenceFiles: [
      {
        name: "schema.sql",
        language: "sql",
        readOnly: true,
        content: `${orphanSchema}\n\n${orphanSeed}`,
      },
    ],
    starterCode: `-- Найди пользователей (id, email) без единого платежа со статусом 'succeeded'.
-- Помни про ловушку NULL в payments.user_id!
SELECT u.id, u.email
FROM users u
ORDER BY u.id ASC;
`,
    sqlConfig: {
      mode: "query",
      schemaSql: orphanSchema,
      seedSql: orphanSeed,
      orderMatters: true,
    },
    staticChecks: [
      {
        id: "use-not-exists",
        name: "Использован безопасный NOT EXISTS вместо NOT IN",
        description: "Запрос защищён от NULL-ловушки",
        mustMatch: ["NOT\\s+EXISTS"],
        mustNotMatch: ["NOT\\s+IN"],
        failureHint: "Используй `WHERE NOT EXISTS (SELECT 1 FROM payments p WHERE p.user_id = u.id AND p.status = 'succeeded')`!",
      },
    ],
    hints: [
      {
        level: 1,
        title: "Почему NOT IN не работает",
        content:
          "Поскольку в `payments` есть строка `(3, NULL, 'succeeded', 9999)`, выражение `u.id NOT IN (1, NULL, 3)` для любого `u.id` вычисляется в `UNKNOWN`, и не проходит `WHERE`.",
      },
      {
        level: 2,
        title: "Коррелированный NOT EXISTS",
        content:
          "`WHERE NOT EXISTS (SELECT 1 FROM payments p WHERE p.user_id = u.id AND p.status = 'succeeded')` проверяет совпадение по индексу и игнорирует строки с `p.user_id IS NULL`.",
      },
      {
        level: 3,
        title: "Сортировка",
        content: "Добавь в конце `ORDER BY u.id ASC` — в выдаче должны оказаться Bob (`failed`) и Dave (нет платежей).",
      },
    ],
    solutionCode: `SELECT u.id, u.email
FROM users u
WHERE NOT EXISTS (
    SELECT 1
    FROM payments p
    WHERE p.user_id = u.id
      AND p.status = 'succeeded'
)
ORDER BY u.id ASC;
`,
    solutionExplanation:
      "`NOT EXISTS` невосприимчив к `NULL` в правой таблице и в PostgreSQL компилируется в быстрый Hash/Merge Anti-Join.",
  },
  {
    id: "s1-having-categories",
    courseId: "sql-for-go",
    moduleSlug: "sql-joins-modeling",
    order: 3,
    title: "Сводка категорий: JOIN + COUNT(DISTINCT) + HAVING",
    subtitle: "Отфильтруй прибыльные категории с ≥ 2 уникальными товарами и выручкой > 10000",
    difficulty: "middle",
    xp: 150,
    estimatedMinutes: 12,
    levelBadge: "SQL · HAVING",
    tags: ["sql", "JOIN", "GROUP BY", "HAVING", "DISTINCT"],
    kind: "sql-exec",
    scenario:
      "Отчёт для витрины маркетплейса: нужно найти категории товаров из `products` + `order_items`, по которым среди оплаченных позиций (`status = 'paid'`) продано **не менее 2 уникальных товаров** (`COUNT(DISTINCT p.id) >= 2`) и суммарная выручка `SUM(oi.qty * oi.unit_price)` **строго больше 10000**.",
    requirements: [
      "Верни колонки `category`, `unique_products`, `revenue`.",
      "Учитывай только позиции `order_items.status = 'paid'` (исключи `'refunded'`).",
      "Отфильтруй группы через `HAVING COUNT(DISTINCT p.id) >= 2 AND SUM(oi.qty * oi.unit_price) > 10000`.",
      "Отсортируй по `revenue DESC`.",
    ],
    entryFile: "query.sql",
    language: "sql",
    referenceFiles: [
      {
        name: "schema.sql",
        language: "sql",
        readOnly: true,
        content: `${catSchema}\n\n${catSeed}`,
      },
    ],
    starterCode: `-- Верни category, unique_products, revenue
-- Условия: только status = 'paid', >= 2 уникальных товара, revenue > 10000
SELECT
    p.category
FROM products p
JOIN order_items oi ON oi.product_id = p.id;
`,
    sqlConfig: {
      mode: "query",
      schemaSql: catSchema,
      seedSql: catSeed,
      orderMatters: true,
    },
    hints: [
      {
        level: 1,
        title: "WHERE vs HAVING",
        content:
          "Фильтрация отдельных строк (`oi.status = 'paid'`) всегда идёт в `WHERE` ДО группировки, а фильтрация агрегатов (`COUNT(DISTINCT ...) >= 2` и `SUM(...) > 10000`) — в `HAVING` ПОСЛЕ `GROUP BY`!",
      },
      {
        level: 2,
        title: "Подсчёт выручки",
        content: "Выручка строки — это `oi.qty * oi.unit_price`, значит по группе: `SUM(oi.qty * oi.unit_price) AS revenue`.",
      },
      {
        level: 3,
        title: "Готовый HAVING",
        content:
          "`GROUP BY p.category HAVING COUNT(DISTINCT p.id) >= 2 AND SUM(oi.qty * oi.unit_price) > 10000 ORDER BY revenue DESC`.",
      },
    ],
    solutionCode: `SELECT
    p.category,
    COUNT(DISTINCT p.id) AS unique_products,
    SUM(oi.qty * oi.unit_price) AS revenue
FROM products p
JOIN order_items oi ON oi.product_id = p.id
WHERE oi.status = 'paid'
GROUP BY p.category
HAVING COUNT(DISTINCT p.id) >= 2
   AND SUM(oi.qty * oi.unit_price) > 10000
ORDER BY revenue DESC;
`,
    solutionExplanation:
      "`WHERE` отсеивает возвраты до агрегации, а `HAVING` оставляет только категории `courses` и `books` (отсекая `hardware` с 1 товаром и `merch` с низкой выручкой).",
  },
  {
    id: "s1-ddl-wallet-constraints",
    courseId: "sql-for-go",
    moduleSlug: "sql-joins-modeling",
    order: 4,
    title: "DDL: Спроектируй пуленепробиваемую схему кошелька",
    subtitle: "CHECK (balance >= 0), UNIQUE idempotency_key, FOREIGN KEY и запрет перевода самому себе",
    difficulty: "middle-plus",
    xp: 180,
    estimatedMinutes: 15,
    levelBadge: "SQL · DDL",
    tags: ["sql", "DDL", "CHECK", "UNIQUE", "FOREIGN KEY"],
    kind: "sql-exec",
    scenario:
      "Спроектируй DDL двух таблиц (`wallets` и `transfers`) для финтех-сервиса на Go. Наши тесты реально запустят твой DDL и попробуют сломать БД: вставить отрицательный баланс, перевод на 0 рублей, перевод самому себе, дубликат `idempotency_key` и перевод с несуществующего кошелька. База ДОЛЖНА сама отвергнуть все 5 атак!",
    requirements: [
      "Таблица `wallets`: `id INTEGER PRIMARY KEY`, `owner TEXT NOT NULL`, `balance INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0)`.",
      "Таблица `transfers`: `id INTEGER PRIMARY KEY`, `idempotency_key TEXT NOT NULL UNIQUE`, `from_wallet_id INTEGER NOT NULL REFERENCES wallets(id)`, `to_wallet_id INTEGER NOT NULL REFERENCES wallets(id)`, `amount INTEGER NOT NULL CHECK (amount > 0)`.",
      "Добавь табличный констрейнт `CHECK (from_wallet_id <> to_wallet_id)`, запрещающий перевод самому себе.",
    ],
    entryFile: "schema.sql",
    language: "sql",
    starterCode: `-- Создай таблицы wallets и transfers со всеми бизнес-констрейнтами!
CREATE TABLE wallets (
    id INTEGER PRIMARY KEY,
    owner TEXT NOT NULL,
    balance INTEGER NOT NULL DEFAULT 0
    -- TODO: добавь CHECK (balance >= 0)
);

CREATE TABLE transfers (
    id INTEGER PRIMARY KEY,
    idempotency_key TEXT NOT NULL,
    from_wallet_id INTEGER NOT NULL,
    to_wallet_id INTEGER NOT NULL,
    amount INTEGER NOT NULL
    -- TODO: UNIQUE, REFERENCES wallets(id), CHECK (amount > 0), CHECK (from_wallet_id <> to_wallet_id)
);
`,
    sqlConfig: {
      mode: "ddl-test",
      schemaSql: "",
      ddlAssertions: [
        {
          name: "Вставка валидных кошельков и перевода",
          sql: `INSERT INTO wallets (id, owner, balance) VALUES (1, 'Alice', 5000), (2, 'Bob', 1000);
                INSERT INTO transfers (id, idempotency_key, from_wallet_id, to_wallet_id, amount) VALUES (1, 'key-1', 1, 2, 500);`,
          expectSuccess: true,
          failureHint: "Валидные кошельки и перевод должны успешно вставляться!",
        },
        {
          name: "Запрет отрицательного баланса (CHECK balance >= 0)",
          sql: `INSERT INTO wallets (id, owner, balance) VALUES (3, 'Hacker', -100);`,
          expectSuccess: false,
          failureHint: "БД пропустила отрицательный баланс! Добавь CHECK (balance >= 0) в wallets.",
        },
        {
          name: "Запрет перевода с amount <= 0",
          sql: `INSERT INTO transfers (id, idempotency_key, from_wallet_id, to_wallet_id, amount) VALUES (2, 'key-zero', 1, 2, 0);`,
          expectSuccess: false,
          failureHint: "БД пропустила нулевую сумму! Добавь CHECK (amount > 0) в transfers.",
        },
        {
          name: "Запрет дубликата idempotency_key (UNIQUE)",
          sql: `INSERT INTO transfers (id, idempotency_key, from_wallet_id, to_wallet_id, amount) VALUES (3, 'key-1', 1, 2, 100);`,
          expectSuccess: false,
          failureHint: "Дубликат idempotency_key прошёл! Добавь UNIQUE на idempotency_key.",
        },
        {
          name: "Запрет перевода самому себе (from_wallet_id <> to_wallet_id)",
          sql: `INSERT INTO transfers (id, idempotency_key, from_wallet_id, to_wallet_id, amount) VALUES (4, 'key-self', 1, 1, 100);`,
          expectSuccess: false,
          failureHint: "Перевод самому себе прошёл! Добавь CHECK (from_wallet_id <> to_wallet_id).",
        },
        {
          name: "Запрет несуществующего кошелька (FOREIGN KEY)",
          sql: `INSERT INTO transfers (id, idempotency_key, from_wallet_id, to_wallet_id, amount) VALUES (5, 'key-fk', 1, 999, 100);`,
          expectSuccess: false,
          failureHint: "Несуществующий to_wallet_id прошёл! Добавь REFERENCES wallets(id).",
        },
      ],
    },
    hints: [
      {
        level: 1,
        title: "Констрейнты в wallets",
        content: "Допиши `CHECK (balance >= 0)` на колонку `balance`.",
      },
      {
        level: 2,
        title: "Внешние ключи и UNIQUE в transfers",
        content:
          "Поставь `UNIQUE` на `idempotency_key` и `REFERENCES wallets(id)` на обе колонки `from_wallet_id` и `to_wallet_id`.",
      },
      {
        level: 3,
        title: "Табличный CHECK",
        content: "В конце `CREATE TABLE transfers (...)` добавь `CHECK (from_wallet_id <> to_wallet_id)`.",
      },
    ],
    solutionCode: `CREATE TABLE wallets (
    id INTEGER PRIMARY KEY,
    owner TEXT NOT NULL,
    balance INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0)
);

CREATE TABLE transfers (
    id INTEGER PRIMARY KEY,
    idempotency_key TEXT NOT NULL UNIQUE,
    from_wallet_id INTEGER NOT NULL REFERENCES wallets(id),
    to_wallet_id INTEGER NOT NULL REFERENCES wallets(id),
    amount INTEGER NOT NULL CHECK (amount > 0),
    CHECK (from_wallet_id <> to_wallet_id)
);
`,
    solutionExplanation:
      "Такая схема превращает БД в последний нерушимый рубеж защиты: при нарушении любого инварианта Go получит чёткую ошибку constraint violation (в Postgres — `23505`, `23503`, `23514`).",
  },
];

// ============================================================================
// SQL MODULE 2: CTE & WINDOW FUNCTIONS
// ============================================================================
export const sqlMod2Windows: CourseModule = {
  slug: "sql-cte-windows",
  courseId: "sql-for-go",
  order: 2,
  title: "SQL для Go · Модуль 2: CTE и Оконные функции (WINDOW)",
  shortTitle: "CTE & Windows",
  subtitle: "ROW_NUMBER, DENSE_RANK, SUM() OVER, LAG() и WITH — заменяем десятки N+1 циклов одним запросом",
  description:
    "Оконные функции — самый мощный инструмент, который отличает мидла от синьора в SQL. Вместо того чтобы тянуть 100 000 строк в Go-слайс и сортировать в памяти, считаем последние статусы заказов, нарастающий баланс (Running Total), топ-N по группам и аномалии задержек прямо в движке СУБД.",
  accent: "emerald",
  icon: "table",
  estimatedHours: "3–4 часа",
  skills: [
    "CTE (WITH ... AS)",
    "ROW_NUMBER() OVER",
    "DENSE_RANK() Top-N",
    "SUM() OVER Running Total",
    "LAG() / LEAD() дельты",
  ],
  theory: [
    {
      id: "sql-window-basics",
      title: "Как работают Оконные функции и почему они не схлопывают строки",
      badge: "WINDOW",
      levelTag: "Core Power",
      summary:
        "В отличие от `GROUP BY`, оконная функция `fn() OVER (PARTITION BY ... ORDER BY ...)` вычисляет агрегат или ранг для каждой строки, **сохраняя все исходные строки и колонки**.",
      paragraphs: [
        "Главное правило синтаксиса: оконную функцию **нельзя** использовать напрямую в `WHERE` (потому что `WHERE` выполняется ДО оконных функций!). Классический паттерн — обернуть расчёт окна в **CTE (`WITH ranked AS (...)`)**, а во внешнем `SELECT` отфильтровать `WHERE rn = 1`.",
        "`ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY created_at DESC, id DESC)` — золотой стандарт для задачи «достать ровно по одной последней записи на каждую сущность» (например, текущий статус заказа из event-лога).",
        "`SUM(delta) OVER (PARTITION BY account_id ORDER BY created_at ASC, id ASC)` — моментально строит **нарастающий итог** (Running Total) по банковской выписке прямо в БД.",
        "`LAG(latency_ms) OVER (PARTITION BY service ORDER BY ts)` — даёт доступ к значению предыдущей строки в той же партиции без самосоединения (`SELF JOIN`)!",
      ],
      codeExample: {
        filename: "window_patterns.sql",
        language: "sql",
        code: `-- 1. Последний статус каждого заказа (за 1 запрос, 0 N+1!)
WITH ranked AS (
    SELECT
        order_id,
        status,
        created_at,
        ROW_NUMBER() OVER (
            PARTITION BY order_id
            ORDER BY created_at DESC, id DESC
        ) AS rn
    FROM order_events
)
SELECT order_id, status, created_at
FROM ranked
WHERE rn = 1;

-- 2. Нарастающий баланс счёта
SELECT
    account_id,
    created_at,
    delta,
    SUM(delta) OVER (
        PARTITION BY account_id
        ORDER BY created_at ASC, id ASC
    ) AS running_balance
FROM ledger_entries;`,
        caption: "Два самых частых оконных паттерна в Go-бэкенде: последняя запись на сущность и running total",
      },
      comparisonTable: {
        headers: ["Функция", "Что делает при одинаковых значениях", "Типичный кейс"],
        rows: [
          ["`ROW_NUMBER()`", "Всегда уникальные 1, 2, 3, 4", "Дедупликация, последняя запись, пагинация"],
          ["`RANK()`", "Пропускает ранги: 1, 2, 2, 4", "Спортивные таблицы лидеров"],
          ["`DENSE_RANK()`", "Без пропусков: 1, 2, 2, 3", "Топ-N уровней цен в каждой категории"],
          ["`SUM() OVER (...)`", "Нарастающий итог по порядку ORDER BY", "Выписка баланса, накопительная выручка"],
          ["`LAG() / LEAD()`", "Значение предыдущей / следующей строки", "Дельта метрик, время между событиями"],
        ],
      },
    },
  ],
};

const eventsSchema = `CREATE TABLE order_events (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL
);`;

const eventsSeed = `INSERT INTO order_events (id, order_id, status, created_at) VALUES
  (1, 100, 'created', '2026-02-01T10:00:00Z'),
  (2, 100, 'paid',    '2026-02-01T10:05:00Z'),
  (3, 100, 'shipped', '2026-02-02T08:00:00Z'),
  (4, 101, 'created', '2026-02-01T11:00:00Z'),
  (5, 101, 'canceled','2026-02-01T11:30:00Z'),
  (6, 102, 'created', '2026-02-03T09:00:00Z');`;

const ledgerSchema = `CREATE TABLE ledger_entries (
  id INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL,
  delta INTEGER NOT NULL,
  created_at TEXT NOT NULL
);`;

const ledgerSeed = `INSERT INTO ledger_entries (id, account_id, delta, created_at) VALUES
  (1, 10, 5000, '2026-02-01T10:00:00Z'),
  (2, 10, -1500, '2026-02-01T12:00:00Z'),
  (3, 10, 2000, '2026-02-02T09:00:00Z'),
  (4, 20, 8000, '2026-02-01T08:00:00Z'),
  (5, 20, -3000, '2026-02-01T14:00:00Z');`;

const topProdSchema = `CREATE TABLE products (
  id INTEGER PRIMARY KEY,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  price INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);`;

const topProdSeed = `INSERT INTO products (id, category, title, price, active) VALUES
  (1, 'db', 'Postgres Pro', 9000, 1),
  (2, 'db', 'SQLite Deep', 7000, 1),
  (3, 'db', 'Redis Core', 5000, 1),
  (4, 'db', 'Archived Oracle', 99000, 0),
  (5, 'go', 'Go Concurrency', 8000, 1),
  (6, 'go', 'gRPC in Action', 8000, 1),
  (7, 'go', 'Go Basics', 3000, 1);`;

const latencySchema = `CREATE TABLE service_metrics (
  id INTEGER PRIMARY KEY,
  service TEXT NOT NULL,
  ts TEXT NOT NULL,
  latency_ms INTEGER NOT NULL
);`;

const latencySeed = `INSERT INTO service_metrics (id, service, ts, latency_ms) VALUES
  (1, 'auth', '2026-02-01T10:00:00Z', 40),
  (2, 'auth', '2026-02-01T10:01:00Z', 55),
  (3, 'auth', '2026-02-01T10:02:00Z', 210),
  (4, 'auth', '2026-02-01T10:03:00Z', 190),
  (5, 'pay',  '2026-02-01T10:00:00Z', 120),
  (6, 'pay',  '2026-02-01T10:01:00Z', 250),
  (7, 'pay',  '2026-02-01T10:02:00Z', 260);`;

export const sqlMod2Tasks: CourseTask[] = [
  {
    id: "s2-latest-order-status",
    courseId: "sql-for-go",
    moduleSlug: "sql-cte-windows",
    order: 1,
    title: "Последний статус каждого заказа (CTE + ROW_NUMBER)",
    subtitle: "Достань самую свежую запись из event-лога order_events для каждого order_id",
    difficulty: "middle",
    xp: 160,
    estimatedMinutes: 12,
    levelBadge: "SQL · ROW_NUMBER",
    tags: ["sql", "CTE", "ROW_NUMBER", "window"],
    kind: "sql-exec",
    scenario:
      "В Event-Sourcing сервисе статусы заказов пишутся как append-only события в `order_events`. Напиши один запрос с `WITH` и `ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY created_at DESC, id DESC)`, чтобы вернуть текущий (последний) статус каждого заказа!",
    requirements: [
      "Верни колонки `order_id`, `status`, `created_at`.",
      "Для каждого `order_id` должна вернуться ровно 1 строка с максимальным `created_at` (при равенстве — максимальный `id`).",
      "Отсортируй результат по `order_id ASC`.",
    ],
    entryFile: "query.sql",
    language: "sql",
    referenceFiles: [
      { name: "schema.sql", language: "sql", readOnly: true, content: `${eventsSchema}\n\n${eventsSeed}` },
    ],
    starterCode: `-- Верни последний статус каждого заказа: order_id, status, created_at
WITH ranked AS (
    SELECT
        order_id,
        status,
        created_at
        -- TODO: добавь ROW_NUMBER() OVER (...) AS rn
    FROM order_events
)
SELECT order_id, status, created_at
FROM ranked
ORDER BY order_id ASC;
`,
    sqlConfig: {
      mode: "query",
      schemaSql: eventsSchema,
      seedSql: eventsSeed,
      orderMatters: true,
    },
    hints: [
      {
        level: 1,
        title: "Разбиение на окна по order_id",
        content: "Внутри CTE напиши `ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY created_at DESC, id DESC) AS rn`.",
      },
      {
        level: 2,
        title: "Фильтрация во внешнем SELECT",
        content: "Во внешнем запросе добавь `WHERE rn = 1` перед `ORDER BY order_id ASC`.",
      },
      {
        level: 3,
        title: "Проверка колонок",
        content: "Не включай колонку `rn` в финальный `SELECT` — нужны только `order_id, status, created_at`.",
      },
    ],
    solutionCode: `WITH ranked AS (
    SELECT
        order_id,
        status,
        created_at,
        ROW_NUMBER() OVER (
            PARTITION BY order_id
            ORDER BY created_at DESC, id DESC
        ) AS rn
    FROM order_events
)
SELECT order_id, status, created_at
FROM ranked
WHERE rn = 1
ORDER BY order_id ASC;
`,
    solutionExplanation:
      "Вместо `GROUP BY` + повторного `JOIN` по `MAX(created_at)` оконная функция `ROW_NUMBER()` делает проход за один раз и корректно разруливает одинаковые timestamp-ы через `id DESC`.",
  },
  {
    id: "s2-running-balance",
    courseId: "sql-for-go",
    moduleSlug: "sql-cte-windows",
    order: 2,
    title: "Банковская выписка: Нарастающий баланс (SUM OVER)",
    subtitle: "Посчитай running_balance после каждой проводки внутри каждого account_id",
    difficulty: "middle",
    xp: 160,
    estimatedMinutes: 12,
    levelBadge: "SQL · Running Total",
    tags: ["sql", "SUM OVER", "ledger", "window"],
    kind: "sql-exec",
    scenario:
      "Для экрана истории операций кошелька в Go нужно вернуть все проводки из `ledger_entries` вместе с колонкой `running_balance` — балансом счёта ровно ПОСЛЕ каждой операции.",
    requirements: [
      "Верни колонки `id`, `account_id`, `delta`, `running_balance`.",
      "`running_balance` считается как `SUM(delta) OVER (PARTITION BY account_id ORDER BY created_at ASC, id ASC)`.",
      "Отсортируй итог по `account_id ASC, created_at ASC, id ASC`.",
    ],
    entryFile: "query.sql",
    language: "sql",
    referenceFiles: [
      { name: "schema.sql", language: "sql", readOnly: true, content: `${ledgerSchema}\n\n${ledgerSeed}` },
    ],
    starterCode: `-- Посчитай нарастающий баланс по каждому account_id
SELECT
    id,
    account_id,
    delta
    -- TODO: добавь SUM(delta) OVER (...) AS running_balance
FROM ledger_entries
ORDER BY account_id ASC, created_at ASC, id ASC;
`,
    sqlConfig: {
      mode: "query",
      schemaSql: ledgerSchema,
      seedSql: ledgerSeed,
      orderMatters: true,
    },
    hints: [
      {
        level: 1,
        title: "Окно SUM() OVER",
        content:
          "Когда в `OVER(...)` указан `ORDER BY`, SQL автоматически считает накопительную сумму от начала партиции до текущей строки!",
      },
      {
        level: 2,
        title: "Тай-брейкер по id",
        content:
          "Всегда добавляй `id ASC` в `ORDER BY created_at ASC, id ASC`, чтобы две проводки в одну миллисекунду считались детерминированно (иначе `RANGE` сложит их вместе!).",
      },
      {
        level: 3,
        title: "Полное выражение",
        content: "`SUM(delta) OVER (PARTITION BY account_id ORDER BY created_at ASC, id ASC) AS running_balance`.",
      },
    ],
    solutionCode: `SELECT
    id,
    account_id,
    delta,
    SUM(delta) OVER (
        PARTITION BY account_id
        ORDER BY created_at ASC, id ASC
    ) AS running_balance
FROM ledger_entries
ORDER BY account_id ASC, created_at ASC, id ASC;
`,
    solutionExplanation:
      "Оконный `SUM() OVER` вычисляет всю банковскую выписку за один проход без хранения промежуточного баланса в таблице и без циклов в Go.",
  },
  {
    id: "s2-top-n-per-category",
    courseId: "sql-for-go",
    moduleSlug: "sql-cte-windows",
    order: 3,
    title: "Топ-2 активных товара в каждой категории (DENSE_RANK)",
    subtitle: "Отфильтруй неактивные товары до окна и верни топ-2 ценовых ранга по категориям",
    difficulty: "middle-plus",
    xp: 170,
    estimatedMinutes: 14,
    levelBadge: "SQL · Top-N",
    tags: ["sql", "DENSE_RANK", "CTE", "top-n"],
    kind: "sql-exec",
    scenario:
      "Для главной страницы витрины нужно показать по 2 самых дорогих **активных** (`active = 1`) товара в каждой категории (при одинаковой цене оба товара имеют одинаковый `DENSE_RANK` и оба попадают в топ!).",
    requirements: [
      "Учитывай ТОЛЬКО товары с `active = 1` (архивный Oracle за 99000 не должен попасть!).",
      "Присвой ранг через `DENSE_RANK() OVER (PARTITION BY category ORDER BY price DESC) AS rnk`.",
      "Оставь строки с `rnk <= 2` и верни колонки `category`, `title`, `price`, `rnk`.",
      "Отсортируй по `category ASC, price DESC, id ASC`.",
    ],
    entryFile: "query.sql",
    language: "sql",
    referenceFiles: [
      { name: "schema.sql", language: "sql", readOnly: true, content: `${topProdSchema}\n\n${topProdSeed}` },
    ],
    starterCode: `-- Верни топ-2 активных товара по цене в каждой категории: category, title, price, rnk
WITH ranked AS (
    SELECT
        id,
        category,
        title,
        price
    FROM products
)
SELECT category, title, price
FROM ranked;
`,
    sqlConfig: {
      mode: "query",
      schemaSql: topProdSchema,
      seedSql: topProdSeed,
      orderMatters: true,
    },
    hints: [
      {
        level: 1,
        title: "Фильтруй active = 1 внутри CTE",
        content: "Если отфильтровать `active = 1` после окна, архивный товар «украдёт» 1-е место у реального! Ставь `WHERE active = 1` внутри CTE.",
      },
      {
        level: 2,
        title: "DENSE_RANK по убыванию цены",
        content: "`DENSE_RANK() OVER (PARTITION BY category ORDER BY price DESC) AS rnk`.",
      },
      {
        level: 3,
        title: "Внешний SELECT",
        content: "`SELECT category, title, price, rnk FROM ranked WHERE rnk <= 2 ORDER BY category ASC, price DESC, id ASC`.",
      },
    ],
    solutionCode: `WITH ranked AS (
    SELECT
        id,
        category,
        title,
        price,
        DENSE_RANK() OVER (
            PARTITION BY category
            ORDER BY price DESC
        ) AS rnk
    FROM products
    WHERE active = 1
)
SELECT category, title, price, rnk
FROM ranked
WHERE rnk <= 2
ORDER BY category ASC, price DESC, id ASC;
`,
    solutionExplanation:
      "`WHERE active = 1` внутри CTE исключает архивные товары до ранжирования, а `DENSE_RANK()` корректно включает оба товара категории `go` с ценой 8000 под рангом 1 и `Go Basics` под рангом 2.",
  },
  {
    id: "s2-lag-latency-spikes",
    courseId: "sql-for-go",
    moduleSlug: "sql-cte-windows",
    order: 4,
    title: "Детектор скачков Latency через LAG() + CTE",
    subtitle: "Сравни текущую задержку сервиса с предыдущим измерением и найди аномалии > 100ms",
    difficulty: "senior",
    xp: 190,
    estimatedMinutes: 15,
    levelBadge: "SQL · LAG()",
    tags: ["sql", "LAG", "CTE", "observability"],
    kind: "sql-exec",
    scenario:
      "Система мониторинга собирает p99-задержки микросервисов в таблицу `service_metrics`. Напиши запрос с `LAG(latency_ms) OVER (PARTITION BY service ORDER BY ts ASC)`, который для каждой точки вычисляет предыдущую задержку `prev_latency` и прирост `delta_ms = latency_ms - prev_latency`, и возвращает ТОЛЬКО скачки, где `delta_ms > 100`!",
    requirements: [
      "Вычисли `LAG(latency_ms) OVER (PARTITION BY service ORDER BY ts ASC, id ASC) AS prev_latency` внутри CTE.",
      "Верни колонки `service`, `ts`, `prev_latency`, `latency_ms`, `delta_ms`.",
      "Оставь только строки, где `prev_latency IS NOT NULL` и `(latency_ms - prev_latency) > 100`.",
      "Отсортируй по `service ASC, ts ASC`.",
    ],
    entryFile: "query.sql",
    language: "sql",
    referenceFiles: [
      { name: "schema.sql", language: "sql", readOnly: true, content: `${latencySchema}\n\n${latencySeed}` },
    ],
    starterCode: `-- Найди скачки latency_ms > 100ms относительно предыдущего замера того же сервиса!
-- Колонки: service, ts, prev_latency, latency_ms, delta_ms
WITH with_prev AS (
    SELECT
        service,
        ts,
        latency_ms
        -- TODO: LAG(latency_ms) OVER (...) AS prev_latency
    FROM service_metrics
)
SELECT
    service,
    ts,
    latency_ms
FROM with_prev;
`,
    sqlConfig: {
      mode: "query",
      schemaSql: latencySchema,
      seedSql: latencySeed,
      orderMatters: true,
    },
    hints: [
      {
        level: 1,
        title: "LAG по каждому сервису отдельно",
        content: "Обязательно укажи `PARTITION BY service` — иначе первое измерение сервиса `pay` сравнится с последним измерением `auth`!",
      },
      {
        level: 2,
        title: "Вычисление delta_ms",
        content: "Во внешнем `SELECT` напиши `latency_ms - prev_latency AS delta_ms` и в `WHERE` проверь `prev_latency IS NOT NULL AND (latency_ms - prev_latency) > 100`.",
      },
      {
        level: 3,
        title: "Сортировка",
        content: "Добавь `ORDER BY service ASC, ts ASC`.",
      },
    ],
    solutionCode: `WITH with_prev AS (
    SELECT
        service,
        ts,
        latency_ms,
        LAG(latency_ms) OVER (
            PARTITION BY service
            ORDER BY ts ASC, id ASC
        ) AS prev_latency
    FROM service_metrics
)
SELECT
    service,
    ts,
    prev_latency,
    latency_ms,
    latency_ms - prev_latency AS delta_ms
FROM with_prev
WHERE prev_latency IS NOT NULL
  AND (latency_ms - prev_latency) > 100
ORDER BY service ASC, ts ASC;
`,
    solutionExplanation:
      "`LAG()` с `PARTITION BY service` решает задачу сравнения соседних замеров за O(N log N) без дорогих `SELF JOIN` и вытаскивания истории в Go.",
  },
];
