import type { CourseModule, CourseTask } from "@/types/course";

export const mod2Postgres: CourseModule = {
  slug: "postgres-levels",
  order: 2,
  title: "PostgreSQL в Go: от Level 1 до Production (Level 4)",
  shortTitle: "PostgreSQL L1–L4",
  subtitle: "Главный блок курса: database/sql, нативный pgx/v5 + pgxpool, sqlc/Repository/TxManager, PgBouncer и Retry",
  description:
    "Пошаговая эволюция работы с PostgreSQL в Go. Начинаем с правильного тюнинга стандартного database/sql (Level 1), переходим на бинарный протокол pgx/v5 + pgxpool и батчинг (Level 2), строим чистый слой данных с Querier/TxManager, динамическими фильтрами и FOR UPDATE SKIP LOCKED (Level 3), и доводим до продакшн-уровня с PgBouncer, обработкой SQLSTATE (23505/40001/40P01) и retry с backoff (Level 4).",
  accent: "blue",
  icon: "database",
  estimatedHours: "6–8 часов",
  skills: [
    "Level 1: database/sql pool & Null*",
    "Level 2: pgx/v5, pgxpool, Batch, CollectRows",
    "Level 3: sqlc, Querier, TxManager, SKIP LOCKED",
    "Level 4: PgBouncer, pgconn.PgError, Retry 40001",
    "Deadlock-safe transactions",
    "SQL injection prevention",
  ],
  theory: [
    {
      id: "pg-level-1",
      title: "Level 1: Стандартный database/sql + драйвер pgx/v5/stdlib",
      badge: "Level 1",
      levelTag: "Foundation",
      summary:
        "Универсальный интерфейс стандартной библиотеки Go. Главная истина: `*sql.DB` — это НЕ одно соединение, а потокобезопасный пул соединений, который создаётся ОДИН раз на всё приложение.",
      paragraphs: [
        "Сегодня стандарт индустрии для драйвера Postgres — `github.com/jackc/pgx/v5/stdlib` (старый `github.com/lib/pq` находится в режиме maintenance mode). Вызов `sql.Open(\"pgx\", dsn)` НЕ открывает TCP-соединение сразу — он лишь валидирует аргументы. Чтобы убедиться, что БД реально жива при старте сервиса, всегда делай `db.PingContext(ctx)` с таймаутом!",
        "По умолчанию `SetMaxOpenConns(0)` означает **бесконечное** число коннектов — на всплеске трафика Go легко уложит Postgres с ошибкой `53300: sorry, too many clients already`. А `SetMaxIdleConns` по умолчанию равен всего `2` (постоянный пересоздание TCP/TLS рукопожатий!). Базовая формула для одного пода: `MaxOpenConns = 25`, `MaxIdleConns = 25` (или 50–100% от MaxOpen), `ConnMaxLifetime = 30m`, `ConnMaxIdleTime = 5m`.",
        "Три железных правила чтения данных в `database/sql`: 1) После `db.QueryContext` ВСЕГДА пиши `defer rows.Close()` (иначе коннект никогда не вернётся в пул и сервис зависнет!); 2) После цикла `for rows.Next()` ВСЕГДА проверяй `if err := rows.Err(); err != nil` (сетевой обрыв посреди чтения иначе проглотится молча!); 3) Nullable-колонки читай в `sql.NullString` / `sql.NullInt64` или `*string` — сканирование `NULL` в обычный `string` вернёт ошибку.",
        "Для параметров в PostgreSQL используются позиционные плейсхолдеры `$1, $2, $3` (не `?`, как в MySQL!). Никогда не подставляй пользовательский ввод через `fmt.Sprintf` — это мгновенная SQL-инъекция.",
      ],
      codeExample: {
        filename: "pg_level1.go",
        language: "go",
        code: `package storage

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"
)

func OpenPostgresL1(ctx context.Context, dsn string) (*sql.DB, error) {
	db, err := sql.Open("pgx", dsn)
	if err != nil {
		return nil, fmt.Errorf("sql open: %w", err)
	}

	// Обязательный тюнинг пула!
	db.SetMaxOpenConns(25)
	db.SetMaxIdleConns(25)
	db.SetConnMaxLifetime(30 * time.Minute)
	db.SetConnMaxIdleTime(5 * time.Minute)

	pingCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	if err := db.PingContext(pingCtx); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("pg ping: %w", err)
	}
	return db, nil
}

func FindEmail(ctx context.Context, db *sql.DB, userID int64) (string, bool, error) {
	var email sql.NullString
	err := db.QueryRowContext(
		ctx,
		"SELECT email FROM users WHERE id = $1",
		userID,
	).Scan(&email)
	if errors.Is(err, sql.ErrNoRows) {
		return "", false, nil
	}
	if err != nil {
		return "", false, fmt.Errorf("query email: %w", err)
	}
	if !email.Valid {
		return "", true, nil // юзер найден, но email IS NULL
	}
	return email.String, true, nil
}`,
        caption: "Level 1: Правильная инициализация пула database/sql + безопасная обработка sql.ErrNoRows и NULL",
      },
      antiPattern: {
        title: "Утечка коннекта пула и тихая потеря сетевой ошибки",
        badCode: `rows, err := db.Query("SELECT id FROM orders WHERE status = '" + status + "'") // 1) SQLi! 2) Нет ctx!
if err != nil { return nil, err }
// 3) Забыли defer rows.Close() -> утечка коннекта при ошибке Scan!
var ids []int64
for rows.Next() {
    var id int64
    rows.Scan(&id) // 4) Игнор ошибки Scan!
    ids = append(ids, id)
}
return ids, nil // 5) Забыли rows.Err()!`,
        goodCode: `rows, err := db.QueryContext(ctx, "SELECT id FROM orders WHERE status = $1", status)
if err != nil { return nil, err }
defer rows.Close()

var ids []int64
for rows.Next() {
    var id int64
    if err := rows.Scan(&id); err != nil { return nil, err }
    ids = append(ids, id)
}
if err := rows.Err(); err != nil { return nil, err }
return ids, nil`,
        explanation:
          "Каждый из 5 пунктов в плохом примере регулярно встречается на код-ревью и приводит к падению продакшна под нагрузкой.",
      },
    },
    {
      id: "pg-level-2",
      title: "Level 2: Нативный pgx/v5 + pgxpool, CollectRows, Batch и Транзакции",
      badge: "Level 2",
      levelTag: "High Performance",
      summary:
        "Переход с универсального `database/sql` на нативный `pgx/v5` даёт 20–40% прирост скорости, прямой бинарный протокол PostgreSQL, дженерики `CollectRows`, pipelining (`pgx.Batch`) и `CopyFrom`.",
      paragraphs: [
        "В `pgx/v5` пул настраивается через `cfg, err := pgxpool.ParseConfig(dsn)` → настройка `cfg.MaxConns`, `cfg.MinConns`, `cfg.MaxConnLifetime`, `cfg.MaxConnIdleTime`, `cfg.HealthCheckPeriod` → `pgxpool.NewWithConfig(ctx, cfg)`. В отличие от `database/sql`, `pgxpool` умеет сам фоново проверять здоровье коннектов (`HealthCheckPeriod`) и заранее держать разогретые соединения (`MinConns`).",
        "Вместо ручного boilerplate с `rows.Next()` и `rows.Scan(...)` используй дженерики `pgx.CollectRows(rows, pgx.RowToStructByName[Order])` — он сам закроет `rows`, проверит `rows.Err()` и разложит колонки по `db:\"...\"` тегам структуры!",
        "Если нужно выполнить 50 запросов подряд (например, обновить счётчики или вставить пачку событий), не делай 50 round-trip по сети! Используй `pgx.Batch`: поставь запросы в очередь через `batch.Queue(sql, args...)`, отправь одним сетевым пакетом `br := pool.SendBatch(ctx, &batch)` и обязательно закрой `defer br.Close()`. Для массовой заливки 10k+ строк используй `pool.CopyFrom` (протокол `COPY FROM STDIN` — в 10–20 раз быстрее `INSERT`).",
        "Золотой паттерн транзакций в `pgx/v5`: сразу после `tx, err := pool.BeginTx(ctx, pgx.TxOptions{...})` ставь `defer tx.Rollback(ctx)`! Если дальше случится `return err` или `panic` — транзакция откатится. Если дойдём до `tx.Commit(ctx)` — последующий `defer tx.Rollback(ctx)` безопасно вернёт `pgx.ErrTxClosed` (его игнорируют). А чтобы избежать **deadlock** при переводе денег между двумя счетами `fromID` и `toID`, всегда блокируй строки `SELECT ... FOR UPDATE` в едином детерминированном порядке (например, `min(fromID, toID)` первым)!",
      ],
      codeExample: {
        filename: "pg_level2_pgx.go",
        language: "go",
        code: `package storage

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

func NewPgxPool(ctx context.Context, dsn string) (*pgxpool.Pool, error) {
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		return nil, fmt.Errorf("parse config: %w", err)
	}
	cfg.MaxConns = 30
	cfg.MinConns = 5
	cfg.MaxConnLifetime = 30 * time.Minute
	cfg.MaxConnIdleTime = 5 * time.Minute
	cfg.HealthCheckPeriod = 30 * time.Second

	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("create pool: %w", err)
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("ping pg: %w", err)
	}
	return pool, nil
}

// Транзакция с defer tx.Rollback(ctx)
func TransferFunds(ctx context.Context, pool *pgxpool.Pool, fromID, toID, amount int64) error {
	tx, err := pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) // безопасно даже после Commit!

	// Блокируем счета в строго возрастающем порядке ID -> 0 дедлоков!
	first, second := fromID, toID
	if first > second {
		first, second = second, first
	}
	var dummy int64
	if err := tx.QueryRow(ctx, "SELECT balance FROM accounts WHERE id = $1 FOR UPDATE", first).Scan(&dummy); err != nil {
		return err
	}
	if err := tx.QueryRow(ctx, "SELECT balance FROM accounts WHERE id = $1 FOR UPDATE", second).Scan(&dummy); err != nil {
		return err
	}

	if _, err := tx.Exec(ctx, "UPDATE accounts SET balance = balance - $1 WHERE id = $2", amount, fromID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, "UPDATE accounts SET balance = balance + $1 WHERE id = $2", amount, toID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}`,
        caption: "Level 2: Настройка pgxpool + deadlock-safe транзакция с сортировкой блокировок FOR UPDATE",
      },
    },
    {
      id: "pg-level-3",
      title: "Level 3: Архитектура слоя данных — sqlx, squirrel, sqlc, TxManager и SKIP LOCKED",
      badge: "Level 3",
      levelTag: "Architecture",
      summary:
        "Как организовать работу с БД в большом сервисе: выбираем правильный инструмент, отделяем бизнес-логику от транзакций через `DBTX`/`TxManager` и строим надёжные очереди задач прямо в PostgreSQL.",
      paragraphs: [
        "В Go-экосистеме обычно выбирают между 4 подходами: 1) чистый `pgx/v5` (максимум контроля и скорости); 2) `sqlx` (удобные `Select`/`Get` в структуры и `NamedExec`); 3) `squirrel` / `goqu` (когда нужны динамические фильтры каталога с десятком опциональных `WHERE`); 4) **`sqlc`** — абсолютный хит продакшна: ты пишешь чистый SQL, а `sqlc` на этапе компиляции генерирует типобезопасные Go-методы без рефлексии! А вот тяжёлый `GORM` в высоконагруженном Go применяют редко — магия рефлексии, скрытые N+1 и сложные миграции чаще мешают.",
        "Как выполнить два разных репозитория (`OrderRepo` и `AuditRepo`) в **одной транзакции**, не таща `*pgxpool.Pool` и `pgx.Tx` в UseCase-слой? Паттерн **`DBTX` (Querier) + `TxManager`**: определяем общий интерфейс `DBTX` с методами `Exec/Query/QueryRow` (его реализуют И `*pgxpool.Pool`, И `pgx.Tx`!), а `TxManager.WithinTx(ctx, fn)` кладёт `tx` в `context.Context`. Репозиторий вызывает `r.conn(ctx)` — если в контексте есть транзакция, берёт её, иначе берёт `pool`!",
        "Паттерн **`SELECT ... FOR UPDATE SKIP LOCKED`**: позволяет реализовать распределённую очередь задач / Transactional Outbox воркеров прямо на Postgres! 10 подов сервиса одновременно выбирают пачку задач со статусом `'pending'`, и каждый под мгновенно захватывает свои строки, пропуская заблокированные другими воркерами, без взаимного ожидания.",
      ],
      comparisonTable: {
        headers: ["Уровень / Инструмент", "Плюсы", "Минусы", "Когда брать"],
        rows: [
          ["L1: `database/sql`", "Стандарт Go, легко менять СУБД", "Много boilerplate, нет нативных типов PG", "Небольшие сервисы, библиотеки"],
          ["L2: `pgx/v5` + `pgxpool`", "Макс. скорость, Batch, CopyFrom, LISTEN/NOTIFY", "Привязка к PostgreSQL", "Любой highload сервис на Postgres"],
          ["L3: `sqlc` (поверх `pgx`)", "Compile-time проверка SQL, 0 рефлексии", "Плохо подходит для динамических WHERE", "90% продакшн микросервисов на Go"],
          ["L3: `squirrel` + `pgx`", "Идеален для динамических фильтров поиска", "Ошибки SQL видны только в рантайме", "Фильтры/каталоги с 10+ параметрами"],
          ["`GORM`", "Быстрый старт прототипа", "Рефлексия, скрытые запросы, боль в highload", "Админки, MVP за выходные"],
        ],
      },
      codeExample: {
        filename: "tx_manager_and_queue.sql.go",
        language: "go",
        code: `// 1. Общий интерфейс для *pgxpool.Pool и pgx.Tx
type DBTX interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

type txKey struct{}

// 2. Репозиторий сам определяет: мы внутри транзакции или нет!
func (r *Repo) conn(ctx context.Context) DBTX {
	if tx, ok := ctx.Value(txKey{}).(pgx.Tx); ok {
		return tx
	}
	return r.pool
}

// 3. SQL для многопоточной очереди воркеров (SKIP LOCKED!)
const claimJobsSQL = \`
UPDATE jobs
SET status = 'processing', locked_at = NOW()
WHERE id IN (
    SELECT id FROM jobs
    WHERE status = 'pending'
    ORDER BY created_at
    LIMIT $1
    FOR UPDATE SKIP LOCKED
)
RETURNING id, payload;\``,
        caption: "Level 3: Паттерн DBTX + context TxManager и конкурентная выборка задач через FOR UPDATE SKIP LOCKED",
      },
    },
    {
      id: "pg-level-4",
      title: "Level 4: Production Resilience — PgBouncer, SQLSTATE, Retry и Outbox",
      badge: "Level 4",
      levelTag: "Staff / Highload",
      summary:
        "То, что отличает Senior/Staff Go-инженера: работа за PgBouncer в Transaction mode, точный разбор кодов ошибок `pgconn.PgError`, ретраи сериализации `40001` и безопасное завершение пула.",
      paragraphs: [
        "**Ловушка PgBouncer (Transaction Pooling Mode)**: По умолчанию `pgx/v5` кэширует серверные prepared statements (`QueryExecModeCacheStatement`) на уровне TCP-соединения. Но PgBouncer в режиме `transaction` после каждой транзакции может переключить тебя на другой бэкенд Postgres, где этого prepared statement нет → в проде летят случайные ошибки `prepared statement \"stmtcache_...\" does not exist`! Решение в `pgx/v5`: установи `cfg.ConnConfig.DefaultQueryExecMode = pgx.QueryExecModeSimpleProtocol` (или `pgx.QueryExecModeCacheDescribe` — сохраняет бинарный протокол без серверных prepared statements!).",
        "**Разбор кодов PostgreSQL через `errors.As(err, &pgErr)`**: никогда не парси текст ошибки через `strings.Contains`! В Postgres у каждой ошибки есть строгий 5-символьный **SQLSTATE**: `23505` (unique_violation → 409 Conflict / `AlreadyExists`), `23503` (foreign_key_violation → 400/422), `23514` (check_violation), `40001` (serialization_failure → **нужен retry всей транзакции!**), `40P01` (deadlock_detected → **нужен retry всей транзакции!**), `53300` (too_many_connections).",
        "**Retry с Exponential Backoff + Context**: при `Serializable` изоляции Postgres честно предупреждает об аномалии кодом `40001` — это не баг, а штатный сигнал повторить транзакцию. Обязательно уважай `ctx.Done()` во время сна `select { case <-ctx.Done(): return ctx.Err() case <-time.After(delay): }`!",
        "**Transactional Outbox**: если сервис должен обновить БД И отправить событие в Kafka/RabbitMQ — никогда не делай `db.Commit(); kafka.Publish()` (если под упадёт между ними — событие потеряно навсегда). Вместо этого записывай событие в таблицу `outbox_events` В ТОЙ ЖЕ транзакции, а отдельный воркер через `FOR UPDATE SKIP LOCKED` доставит его в брокер с гарантией at-least-once.",
      ],
      codeExample: {
        filename: "pg_level4_resilience.go",
        language: "go",
        code: `package resilience

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// PgBouncer-совместимая конфигурация пула (Transaction mode!)
func NewPgBouncerPool(ctx context.Context, dsn string) (*pgxpool.Pool, error) {
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		return nil, err
	}
	// Отключаем серверные prepared statements — критично для PgBouncer!
	cfg.ConnConfig.DefaultQueryExecMode = pgx.QueryExecModeSimpleProtocol
	cfg.MaxConns = 20
	cfg.MaxConnLifetime = 15 * time.Minute
	return pgxpool.NewWithConfig(ctx, cfg)
}

func IsRetryablePGError(err error) bool {
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) {
		return false
	}
	return pgErr.Code == "40001" || pgErr.Code == "40P01"
}`,
        caption: "Level 4: Отключение prepared statements для PgBouncer и точная проверка SQLSTATE 40001/40P01",
      },
      keyTakeaways: [
        "За PgBouncer (Transaction mode) всегда задавай `QueryExecModeSimpleProtocol` или `QueryExecModeCacheDescribe`.",
        "Уважай `ctx.Done()` в retry-циклах — не используй `time.Sleep`, используй `time.NewTimer` + `select`.",
        "При `SIGTERM` сначала останови HTTP/gRPC-сервер (`GracefulStop`), дождись завершения активных запросов, и только ПОТОМ вызывай `pool.Close()`.",
      ],
    },
  ],
};

// Reusable mock database/sql driver for Level 1 tasks so real `database/sql` runs locally!
const mockSQLDriverSupport = `package pglevel1

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"io"
	"strings"
	"sync"
)

type mockAccount struct {
	ID      int64
	Owner   string
	Balance int64
	Note    any // string or nil
}

type mockDBState struct {
	mu           sync.Mutex
	accounts     map[int64]mockAccount
	pingErr      error
	rowsErr      error
	openRows     int
	queriesLog   []string
	failOnSQLi   bool
}

var testState = &mockDBState{}

func resetMockDB(accounts map[int64]mockAccount) {
	testState.mu.Lock()
	defer testState.mu.Unlock()
	testState.accounts = accounts
	testState.pingErr = nil
	testState.rowsErr = nil
	testState.openRows = 0
	testState.queriesLog = nil
	testState.failOnSQLi = false
}

type mockDriver struct{}
type mockConn struct{}

func init() {
	sql.Register("mockpg", &mockDriver{})
}

func (d *mockDriver) Open(name string) (driver.Conn, error) {
	if strings.TrimSpace(name) == "" {
		return nil, errors.New("empty dsn")
	}
	return &mockConn{}, nil
}

func (c *mockConn) Prepare(query string) (driver.Stmt, error) { return nil, errors.New("not used") }
func (c *mockConn) Close() error                              { return nil }
func (c *mockConn) Begin() (driver.Tx, error)                 { return nil, errors.New("not used") }

func (c *mockConn) Ping(ctx context.Context) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	testState.mu.Lock()
	defer testState.mu.Unlock()
	return testState.pingErr
}

func (c *mockConn) QueryContext(ctx context.Context, query string, args []driver.NamedValue) (driver.Rows, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	testState.mu.Lock()
	defer testState.mu.Unlock()
	testState.queriesLog = append(testState.queriesLog, query)

	qLower := strings.ToLower(query)
	if testState.failOnSQLi && !strings.Contains(query, "$1") {
		return nil, errors.New("SQL injection detected: query must use parameterized $1 placeholder")
	}

	// Single account lookup
	if strings.Contains(qLower, "where id = $1") && len(args) >= 1 {
		id, _ := args[0].Value.(int64)
		acc, ok := testState.accounts[id]
		if !ok {
			testState.openRows++
			return &mockRows{cols: []string{"id", "owner", "balance", "note"}, data: nil}, nil
		}
		testState.openRows++
		return &mockRows{
			cols: []string{"id", "owner", "balance", "note"},
			data: [][]driver.Value{{acc.ID, acc.Owner, acc.Balance, acc.Note}},
		}, nil
	}

	// List by min balance
	if strings.Contains(qLower, "balance >= $1") && len(args) >= 1 {
		minBal, _ := args[0].Value.(int64)
		var rows [][]driver.Value
		for _, acc := range testState.accounts {
			if acc.Balance >= minBal {
				rows = append(rows, []driver.Value{acc.ID, acc.Owner, acc.Balance, acc.Note})
			}
		}
		testState.openRows++
		return &mockRows{
			cols:    []string{"id", "owner", "balance", "note"},
			data:    rows,
			rowsErr: testState.rowsErr,
		}, nil
	}

	return nil, errors.New("unexpected SQL query: " + query)
}

type mockRows struct {
	cols    []string
	data    [][]driver.Value
	idx     int
	closed  bool
	rowsErr error
}

func (r *mockRows) Columns() []string { return r.cols }

func (r *mockRows) Close() error {
	if !r.closed {
		r.closed = true
		testState.mu.Lock()
		testState.openRows--
		testState.mu.Unlock()
	}
	return nil
}

func (r *mockRows) Next(dest []driver.Value) error {
	if r.idx >= len(r.data) {
		if r.rowsErr != nil {
			return r.rowsErr
		}
		return io.EOF
	}
	row := r.data[r.idx]
	r.idx++
	for i := range dest {
		if i < len(row) {
			dest[i] = row[i]
		}
	}
	return nil
}
`;

export const mod2Tasks: CourseTask[] = [
  {
    id: "m2-pg-level1-sql-pool",
    moduleSlug: "postgres-levels",
    order: 1,
    title: "[PG Level 1] Пул database/sql, ErrNoRows и NullString",
    subtitle: "Настрой пул *sql.DB, PingContext, безопасное чтение NULL и проверку rows.Err()",
    difficulty: "middle",
    xp: 160,
    estimatedMinutes: 18,
    levelBadge: "PG Level 1",
    tags: ["postgres", "database/sql", "pool", "NullString", "ErrNoRows"],
    kind: "go-test",
    scenario:
      "Ты поднимаешь первый сервис работы со счетами на стандартном `database/sql` (в тестах используется локальный драйвер `\"mockpg\"`, эмулирующий PostgreSQL). Тебе нужно: 1) открыть и правильно затюнить пул в `OpenPool`, сделав `PingContext`; 2) реализовать `GetAccount` с обработкой `sql.ErrNoRows` и `sql.NullString` для колонки `note`; 3) реализовать `ListRichAccounts`, не забыв `defer rows.Close()` и `rows.Err()`!",
    requirements: [
      "`OpenPool(ctx, driverName, dsn)`: вызывает `sql.Open`, выставляет `MaxOpenConns(25)`, `MaxIdleConns(10)`, `ConnMaxLifetime(30*time.Minute)`, `ConnMaxIdleTime(5*time.Minute)`, и проверяет соединение через `db.PingContext(ctx)` (при ошибке ping — закрывает `db` и возвращает ошибку!).",
      "`GetAccount(ctx, db, id)`: выполняет `SELECT id, owner, balance, note FROM accounts WHERE id = $1`. Если строка не найдена (`errors.Is(err, sql.ErrNoRows)`) — верни `(Account{}, ErrAccountNotFound)`. Если `note` в БД равен `NULL`, поле `Account.Note` должно быть пустой строкой `\"\"`.",
      "`ListRichAccounts(ctx, db, minBalance)`: выполняет `SELECT id, owner, balance, note FROM accounts WHERE balance >= $1`, обязательно закрывает `rows` через `defer rows.Close()`, сканирует `sql.NullString` и проверяет `rows.Err()` после цикла!",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package pglevel1

import (
	"context"
	"database/sql"
	"errors"
	"time"
)

var ErrAccountNotFound = errors.New("account not found")

type Account struct {
	ID      int64
	Owner   string
	Balance int64
	Note    string
}

func OpenPool(ctx context.Context, driverName, dsn string) (*sql.DB, error) {
	_ = time.Minute
	// TODO: sql.Open, тюнинг пула (25 / 10 / 30m / 5m) и PingContext
	return nil, errors.New("not implemented")
}

func GetAccount(ctx context.Context, db *sql.DB, id int64) (Account, error) {
	// TODO: QueryRowContext с $1, sql.NullString для note, маппинг sql.ErrNoRows -> ErrAccountNotFound
	return Account{}, errors.New("not implemented")
}

func ListRichAccounts(ctx context.Context, db *sql.DB, minBalance int64) ([]Account, error) {
	// TODO: QueryContext с $1, defer rows.Close(), Scan, и проверка rows.Err()
	return nil, errors.New("not implemented")
}
`,
    goSupportCode: mockSQLDriverSupport,
    goTestCode: `package pglevel1

import (
	"context"
	"errors"
	"testing"
)

func TestOpenPool_ConfigAndPing(t *testing.T) {
	resetMockDB(nil)
	db, err := OpenPool(context.Background(), "mockpg", "postgres://user:pass@localhost/bank")
	if err != nil {
		t.Fatalf("OpenPool failed: %v", err)
	}
	defer db.Close()

	if got := db.Stats().MaxOpenConnections; got != 25 {
		t.Fatalf("MaxOpenConnections = %d, want 25", got)
	}

	testState.pingErr = errors.New("connection refused")
	if _, err := OpenPool(context.Background(), "mockpg", "postgres://localhost/bank"); err == nil {
		t.Fatal("expected error when PingContext fails")
	}
}

func TestGetAccount_NullAndNotFound(t *testing.T) {
	resetMockDB(map[int64]mockAccount{
		1: {ID: 1, Owner: "Alice", Balance: 5000, Note: "VIP"},
		2: {ID: 2, Owner: "Bob", Balance: 100, Note: nil}, // NULL in DB!
	})
	db, _ := OpenPool(context.Background(), "mockpg", "postgres://localhost/bank")
	defer db.Close()

	a1, err := GetAccount(context.Background(), db, 1)
	if err != nil || a1.Owner != "Alice" || a1.Note != "VIP" {
		t.Fatalf("GetAccount(1) = %+v, err=%v", a1, err)
	}

	a2, err := GetAccount(context.Background(), db, 2)
	if err != nil || a2.Owner != "Bob" || a2.Note != "" {
		t.Fatalf("GetAccount(2) with NULL note = %+v, err=%v", a2, err)
	}

	_, err = GetAccount(context.Background(), db, 999)
	if !errors.Is(err, ErrAccountNotFound) {
		t.Fatalf("expected ErrAccountNotFound, got %v", err)
	}
}

func TestListRichAccounts_RowsCloseAndRowsErr(t *testing.T) {
	resetMockDB(map[int64]mockAccount{
		1: {ID: 1, Owner: "Alice", Balance: 5000, Note: "VIP"},
		2: {ID: 2, Owner: "Bob", Balance: 200, Note: nil},
		3: {ID: 3, Owner: "Carol", Balance: 9000, Note: nil},
	})
	db, _ := OpenPool(context.Background(), "mockpg", "postgres://localhost/bank")
	defer db.Close()

	list, err := ListRichAccounts(context.Background(), db, 1000)
	if err != nil {
		t.Fatalf("ListRichAccounts err = %v", err)
	}
	if len(list) != 2 {
		t.Fatalf("len(list) = %d, want 2", len(list))
	}
	if testState.openRows != 0 {
		t.Fatalf("утечка rows! openRows = %d (забыли defer rows.Close()?)", testState.openRows)
	}

	// Симулируем сетевой разрыв в середине чтения rows!
	testState.rowsErr = errors.New("unexpected EOF from postgres")
	_, err = ListRichAccounts(context.Background(), db, 1000)
	if err == nil {
		t.Fatal("ошибка rows.Err() была проглочена! Проверяй rows.Err() после цикла rows.Next()")
	}
	if testState.openRows != 0 {
		t.Fatalf("утечка rows при ошибке! openRows = %d", testState.openRows)
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Тюнинг пула в OpenPool",
        content:
          "После `sql.Open(driverName, dsn)` вызови 4 сеттера: `SetMaxOpenConns(25)`, `SetMaxIdleConns(10)`, `SetConnMaxLifetime(30 * time.Minute)`, `SetConnMaxIdleTime(5 * time.Minute)`, а затем `if err := db.PingContext(ctx); err != nil { _ = db.Close(); return nil, err }`.",
      },
      {
        level: 2,
        title: "Чтение NULL в GetAccount",
        content:
          "Заведи `var note sql.NullString` и передай `&note` четвёртым аргументом в `.Scan(&acc.ID, &acc.Owner, &acc.Balance, &note)`. Если `note.Valid`, запиши `acc.Note = note.String`.",
      },
      {
        level: 3,
        title: "Цикл по rows с defer Close и rows.Err",
        content:
          "После `rows, err := db.QueryContext(...)` сразу напиши `defer rows.Close()`. После `for rows.Next()` обязательно проверь `if err := rows.Err(); err != nil { return nil, err }`.",
        codeSnippet: `rows, err := db.QueryContext(ctx, "SELECT id, owner, balance, note FROM accounts WHERE balance >= $1", minBalance)
if err != nil {
	return nil, err
}
defer rows.Close()

var res []Account
for rows.Next() {
	var a Account
	var note sql.NullString
	if err := rows.Scan(&a.ID, &a.Owner, &a.Balance, &note); err != nil {
		return nil, err
	}
	if note.Valid {
		a.Note = note.String
	}
	res = append(res, a)
}
if err := rows.Err(); err != nil {
	return nil, err
}
return res, nil`,
      },
    ],
    solutionCode: `package pglevel1

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"
)

var ErrAccountNotFound = errors.New("account not found")

type Account struct {
	ID      int64
	Owner   string
	Balance int64
	Note    string
}

func OpenPool(ctx context.Context, driverName, dsn string) (*sql.DB, error) {
	db, err := sql.Open(driverName, dsn)
	if err != nil {
		return nil, fmt.Errorf("sql open: %w", err)
	}
	db.SetMaxOpenConns(25)
	db.SetMaxIdleConns(10)
	db.SetConnMaxLifetime(30 * time.Minute)
	db.SetConnMaxIdleTime(5 * time.Minute)

	if err := db.PingContext(ctx); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("ping db: %w", err)
	}
	return db, nil
}

func GetAccount(ctx context.Context, db *sql.DB, id int64) (Account, error) {
	var acc Account
	var note sql.NullString
	err := db.QueryRowContext(
		ctx,
		"SELECT id, owner, balance, note FROM accounts WHERE id = $1",
		id,
	).Scan(&acc.ID, &acc.Owner, &acc.Balance, &note)
	if errors.Is(err, sql.ErrNoRows) {
		return Account{}, ErrAccountNotFound
	}
	if err != nil {
		return Account{}, fmt.Errorf("get account %d: %w", id, err)
	}
	if note.Valid {
		acc.Note = note.String
	}
	return acc, nil
}

func ListRichAccounts(ctx context.Context, db *sql.DB, minBalance int64) ([]Account, error) {
	rows, err := db.QueryContext(
		ctx,
		"SELECT id, owner, balance, note FROM accounts WHERE balance >= $1",
		minBalance,
	)
	if err != nil {
		return nil, fmt.Errorf("list rich accounts: %w", err)
	}
	defer rows.Close()

	accounts := make([]Account, 0)
	for rows.Next() {
		var acc Account
		var note sql.NullString
		if err := rows.Scan(&acc.ID, &acc.Owner, &acc.Balance, &note); err != nil {
			return nil, fmt.Errorf("scan account: %w", err)
		}
		if note.Valid {
			acc.Note = note.String
		}
		accounts = append(accounts, acc)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("rows iteration: %w", err)
	}
	return accounts, nil
}
`,
    solutionExplanation:
      "Это эталонная база Level 1: пул ограничен и прогрет, ping проверяет живость БД при старте, `sql.NullString` защищает от падения на NULL, а `defer rows.Close()` + `rows.Err()` исключают утечку коннектов и тихую потерю ошибок.",
  },
  {
    id: "m2-pg-level1-sqli-bughunt",
    moduleSlug: "postgres-levels",
    order: 2,
    title: "[PG Level 1] Security Audit: 4 критических бага в SQL",
    subtitle: "Устрани SQL-инъекцию, утечку rows, потерянный context и игнорируемую rows.Err()",
    difficulty: "middle",
    xp: 150,
    estimatedMinutes: 12,
    levelBadge: "PG Level 1 · Audit",
    tags: ["postgres", "security", "sql-injection", "rows.Close", "context"],
    kind: "go-test",
    scenario:
      "Во время пентеста в legacy-модуле поиска богатых счетов нашли сразу 4 уязвимости/бага: 1) подстановка параметра через `fmt.Sprintf` (SQL-инъекция!); 2) используется `db.Query` вместо `db.QueryContext(ctx, ...)`, поэтому таймаут запроса не работает; 3) отсутствует `defer rows.Close()`; 4) не проверяется `rows.Err()`. Исправь функцию `SearchAccountsSafe` так, чтобы пройти аудит!",
    requirements: [
      "Замени `fmt.Sprintf` на параметризованный запрос с `$1` (`SELECT id, owner, balance, note FROM accounts WHERE balance >= $1`).",
      "Используй `db.QueryContext(ctx, ...)` (если `ctx` уже отменён, запрос должен немедленно вернуть ошибку контекста).",
      "Обязательно закрой `rows` через `defer rows.Close()`.",
      "Обработай `sql.NullString` и проверь `rows.Err()` после `for rows.Next()`.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package pglevel1

import (
	"context"
	"database/sql"
	"fmt"
)

type AccountInfo struct {
	ID      int64
	Owner   string
	Balance int64
	Note    string
}

// SearchAccountsSafe содержит 4 бага! Исправь все.
func SearchAccountsSafe(ctx context.Context, db *sql.DB, minBalance int64) ([]AccountInfo, error) {
	// БАГ 1 & 2: SQL-инъекция через fmt.Sprintf + игнор ctx!
	query := fmt.Sprintf("SELECT id, owner, balance, note FROM accounts WHERE balance >= %d", minBalance)
	rows, err := db.Query(query)
	if err != nil {
		return nil, err
	}
	// БАГ 3: забыли закрыть rows!

	var out []AccountInfo
	for rows.Next() {
		var a AccountInfo
		var note sql.NullString
		if err := rows.Scan(&a.ID, &a.Owner, &a.Balance, &note); err != nil {
			return nil, err
		}
		a.Note = note.String
		out = append(out, a)
	}
	// БАГ 4: забыли rows.Err()!
	return out, nil
}
`,
    goSupportCode: mockSQLDriverSupport,
    goTestCode: `package pglevel1

import (
	"context"
	"database/sql"
	"errors"
	"testing"
)

func TestSearchAccountsSafe_Audit(t *testing.T) {
	resetMockDB(map[int64]mockAccount{
		1: {ID: 1, Owner: "Neo", Balance: 7000, Note: "Matrix"},
		2: {ID: 2, Owner: "Trinity", Balance: 500, Note: nil},
	})
	testState.failOnSQLi = true

	db, err := sql.Open("mockpg", "postgres://localhost/audit")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()

	// 1. Проверка параметризованного $1 и закрытия rows
	res, err := SearchAccountsSafe(context.Background(), db, 1000)
	if err != nil {
		t.Fatalf("SearchAccountsSafe failed: %v", err)
	}
	if len(res) != 1 || res[0].Owner != "Neo" {
		t.Fatalf("unexpected result: %+v", res)
	}
	if testState.openRows != 0 {
		t.Fatalf("утечка коннекта: openRows = %d", testState.openRows)
	}

	// 2. Проверка отмены контекста
	canceledCtx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := SearchAccountsSafe(canceledCtx, db, 1000); !errors.Is(err, context.Canceled) {
		t.Fatalf("expected context.Canceled, got %v (используй QueryContext!)", err)
	}

	// 3. Проверка rows.Err()
	testState.rowsErr = errors.New("connection reset by peer")
	if _, err := SearchAccountsSafe(context.Background(), db, 1000); err == nil {
		t.Fatal("expected error from rows.Err()")
	}
}
`,
    staticChecks: [
      {
        id: "no-sprintf-sql",
        name: "Отсутствие fmt.Sprintf в SQL",
        description: "SQL-запрос не собирается через fmt.Sprintf",
        mustNotMatch: ["fmt\\.Sprintf\\s*\\([^)]*SELECT"],
        failureHint: "Убери fmt.Sprintf — передавай minBalance параметром через $1!",
      },
    ],
    hints: [
      {
        level: 1,
        title: "Параметризация и контекст",
        content:
          "Замени `fmt.Sprintf` и `db.Query` на `db.QueryContext(ctx, \"SELECT id, owner, balance, note FROM accounts WHERE balance >= $1\", minBalance)`. Не забудь убрать неиспользуемый импорт `fmt`, иначе Go не скомпилируется!",
      },
      {
        level: 2,
        title: "Закрытие rows",
        content: "Сразу после проверки `if err != nil` добавь `defer rows.Close()`.",
      },
      {
        level: 3,
        title: "Финальная проверка rows.Err()",
        content: "Перед `return out, nil` добавь `if err := rows.Err(); err != nil { return nil, err }`.",
      },
    ],
    solutionCode: `package pglevel1

import (
	"context"
	"database/sql"
)

type AccountInfo struct {
	ID      int64
	Owner   string
	Balance int64
	Note    string
}

func SearchAccountsSafe(ctx context.Context, db *sql.DB, minBalance int64) ([]AccountInfo, error) {
	rows, err := db.QueryContext(
		ctx,
		"SELECT id, owner, balance, note FROM accounts WHERE balance >= $1",
		minBalance,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []AccountInfo
	for rows.Next() {
		var a AccountInfo
		var note sql.NullString
		if err := rows.Scan(&a.ID, &a.Owner, &a.Balance, &note); err != nil {
			return nil, err
		}
		if note.Valid {
			a.Note = note.String
		}
		out = append(out, a)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return out, nil
}
`,
    solutionExplanation:
      "Все 4 классические проблемы `database/sql` устранены: параметризация `$1`, передача `ctx` в `QueryContext`, `defer rows.Close()` и проверка `rows.Err()`.",
  },
  {
    id: "m2-pg-level2-pgxpool-batch",
    moduleSlug: "postgres-levels",
    order: 3,
    title: "[PG Level 2] Нативный pgxpool + CollectRows + pgx.Batch",
    subtitle: "Настоящие импорты github.com/jackc/pgx/v5: настройка пула, дженерик маппинг и pipelining",
    difficulty: "middle-plus",
    xp: 200,
    estimatedMinutes: 20,
    levelBadge: "PG Level 2",
    tags: ["pgx/v5", "pgxpool", "CollectRows", "pgx.Batch"],
    kind: "go-test",
    scenario:
      "Переводим сервис телеметрии с `database/sql` на нативный **`github.com/jackc/pgx/v5`**! Реализуй три функции: 1) `ConnectPgxPool` с настройкой `pgxpool.ParseConfig` (`MaxConns=32`, `MinConns=4`, `HealthCheckPeriod=30s`, `MaxConnLifetime=45m`, `Ping`); 2) `FetchActiveMetrics` используя дженерик `pgx.CollectRows` + `pgx.RowToStructByName[Metric]`; 3) `InsertMetricsBatch` через `pgx.Batch` и `pool.SendBatch` (1 сетевой round-trip вместо N!).",
    requirements: [
      "`ConnectPgxPool(ctx, dsn)`: парсит DSN через `pgxpool.ParseConfig`, выставляет `MaxConns = 32`, `MinConns = 4`, `MaxConnLifetime = 45*time.Minute`, `HealthCheckPeriod = 30*time.Second`, создаёт пул `pgxpool.NewWithConfig` и делает `pool.Ping(ctx)` (при ошибке закрывает пул).",
      "`FetchActiveMetrics(ctx, pool, service)`: делает `pool.Query(ctx, \"SELECT id, service, value FROM metrics WHERE service = $1\", service)` и возвращает результат `pgx.CollectRows(rows, pgx.RowToStructByName[Metric])`.",
      "`InsertMetricsBatch(ctx, pool, items)`: если `len(items) == 0` — сразу возвращает `(0, nil)`. Иначе создаёт `var batch pgx.Batch`, добавляет каждый элемент через `batch.Queue(\"INSERT INTO metrics (service, value) VALUES ($1, $2)\", m.Service, m.Value)`, вызывает `br := pool.SendBatch(ctx, &batch)`, обязательно `defer br.Close()`, в цикле вызывает `tag, err := br.Exec()` для каждого элемента и возвращает суммарное число `RowsAffected()`.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package pglevel2

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Metric struct {
	ID      int64   \`db:"id"\`
	Service string  \`db:"service"\`
	Value   float64 \`db:"value"\`
}

func ConnectPgxPool(ctx context.Context, dsn string) (*pgxpool.Pool, error) {
	_ = time.Minute
	// TODO: pgxpool.ParseConfig -> MaxConns=32, MinConns=4, MaxConnLifetime=45m, HealthCheckPeriod=30s -> NewWithConfig -> Ping
	return nil, errors.New("not implemented")
}

func FetchActiveMetrics(ctx context.Context, pool *pgxpool.Pool, service string) ([]Metric, error) {
	_ = pgx.ErrNoRows
	// TODO: pool.Query + pgx.CollectRows(rows, pgx.RowToStructByName[Metric])
	return nil, errors.New("not implemented")
}

func InsertMetricsBatch(ctx context.Context, pool *pgxpool.Pool, items []Metric) (int64, error) {
	// TODO: pgx.Batch + batch.Queue + pool.SendBatch + defer br.Close() + br.Exec()
	return 0, errors.New("not implemented")
}
`,
    goTestCode: `package pglevel2

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

type fakeRows struct {
	cols   []pgx.FieldDescription
	rows   [][]any
	idx    int
	closed bool
}

func (r *fakeRows) Close()                                     { r.closed = true }
func (r *fakeRows) Err() error                                 { return nil }
func (r *fakeRows) CommandTag() pgconn.CommandTag              { return pgconn.NewCommandTag("SELECT", int64(len(r.rows))) }
func (r *fakeRows) FieldDescriptions() []pgx.FieldDescription  { return r.cols }
func (r *fakeRows) Next() bool                                 { r.idx++; return r.idx <= len(r.rows) }
func (r *fakeRows) Scan(dest ...any) error                     { return nil }
func (r *fakeRows) Values() ([]any, error)                     { return r.rows[r.idx-1], nil }

type fakeBatchResults struct {
	total    int
	executed int
	closed   bool
}

func (b *fakeBatchResults) Exec() (pgconn.CommandTag, error) {
	if b.executed >= b.total {
		return pgconn.CommandTag{}, errors.New("too many Exec calls")
	}
	b.executed++
	return pgconn.NewCommandTag("INSERT 0 1", 1), nil
}
func (b *fakeBatchResults) Query() (pgx.Rows, error) { return nil, nil }
func (b *fakeBatchResults) QueryRow() pgx.Row        { return nil }
func (b *fakeBatchResults) Close() error             { b.closed = true; return nil }

type fakeBackend struct {
	pingErr     error
	lastBatch   *pgx.Batch
	lastBR      *fakeBatchResults
	lastRows    *fakeRows
	batchCalls  int
}

func (f *fakeBackend) Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error) {
	return pgconn.NewCommandTag("EXEC 1", 1), nil
}
func (f *fakeBackend) Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error) {
	svc, _ := args[0].(string)
	f.lastRows = &fakeRows{
		cols: []pgx.FieldDescription{{Name: "id"}, {Name: "service"}, {Name: "value"}},
		rows: [][]any{
			{int64(10), svc, 99.5},
			{int64(11), svc, 42.0},
		},
	}
	return f.lastRows, nil
}
func (f *fakeBackend) QueryRow(ctx context.Context, sql string, args ...any) pgx.Row { return nil }
func (f *fakeBackend) BeginTx(ctx context.Context, opts pgx.TxOptions) (pgx.Tx, error) {
	return nil, errors.New("unused")
}
func (f *fakeBackend) SendBatch(ctx context.Context, b *pgx.Batch) pgx.BatchResults {
	f.batchCalls++
	f.lastBatch = b
	f.lastBR = &fakeBatchResults{total: b.Len()}
	return f.lastBR
}
func (f *fakeBackend) Ping(ctx context.Context) error { return f.pingErr }

func TestConnectPgxPool(t *testing.T) {
	fb := &fakeBackend{}
	pgxpool.SetTestBackend(fb)

	pool, err := ConnectPgxPool(context.Background(), "postgres://app:secret@localhost:5432/metrics")
	if err != nil {
		t.Fatalf("ConnectPgxPool failed: %v", err)
	}
	defer pool.Close()

	cfg := pool.Config()
	if cfg.MaxConns != 32 || cfg.MinConns != 4 || cfg.MaxConnLifetime != 45*time.Minute || cfg.HealthCheckPeriod != 30*time.Second {
		t.Fatalf("wrong pool config: MaxConns=%d MinConns=%d Lifetime=%v HealthCheck=%v",
			cfg.MaxConns, cfg.MinConns, cfg.MaxConnLifetime, cfg.HealthCheckPeriod)
	}

	fb.pingErr = errors.New("pg down")
	if _, err := ConnectPgxPool(context.Background(), "postgres://app:secret@localhost:5432/metrics"); err == nil {
		t.Fatal("expected ping error")
	}
}

func TestFetchActiveMetrics_CollectRows(t *testing.T) {
	fb := &fakeBackend{}
	pgxpool.SetTestBackend(fb)
	pool, _ := ConnectPgxPool(context.Background(), "postgres://localhost/metrics")

	got, err := FetchActiveMetrics(context.Background(), pool, "payments")
	if err != nil {
		t.Fatalf("FetchActiveMetrics err: %v", err)
	}
	if len(got) != 2 || got[0].ID != 10 || got[0].Service != "payments" || got[0].Value != 99.5 {
		t.Fatalf("unexpected metrics: %+v", got)
	}
	if !fb.lastRows.closed {
		t.Fatal("rows were not closed (CollectRows closes them automatically)")
	}
}

func TestInsertMetricsBatch(t *testing.T) {
	fb := &fakeBackend{}
	pgxpool.SetTestBackend(fb)
	pool, _ := ConnectPgxPool(context.Background(), "postgres://localhost/metrics")

	items := []Metric{
		{Service: "auth", Value: 1.2},
		{Service: "billing", Value: 3.4},
		{Service: "grpc", Value: 5.6},
	}
	affected, err := InsertMetricsBatch(context.Background(), pool, items)
	if err != nil {
		t.Fatalf("InsertMetricsBatch err: %v", err)
	}
	if affected != 3 {
		t.Fatalf("affected = %d, want 3", affected)
	}
	if fb.batchCalls != 1 {
		t.Fatalf("SendBatch called %d times, want 1", fb.batchCalls)
	}
	if fb.lastBR == nil || !fb.lastBR.closed {
		t.Fatal("BatchResults was not closed! Add defer br.Close()")
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Конфигурация pgxpool",
        content:
          "Вызови `cfg, err := pgxpool.ParseConfig(dsn)`, выставь все 4 поля (`MaxConns`, `MinConns`, `MaxConnLifetime`, `HealthCheckPeriod`), затем `pgxpool.NewWithConfig(ctx, cfg)` и `pool.Ping(ctx)`.",
      },
      {
        level: 2,
        title: "Дженерик CollectRows",
        content:
          "`rows, err := pool.Query(ctx, \"SELECT id, service, value FROM metrics WHERE service = $1\", service)` → затем просто `return pgx.CollectRows(rows, pgx.RowToStructByName[Metric])`.",
      },
      {
        level: 3,
        title: "Использование pgx.Batch",
        content:
          "Создай `batch := &pgx.Batch{}`, в цикле вызови `batch.Queue(...)`, затем `br := pool.SendBatch(ctx, batch)` + `defer br.Close()`. Для каждого элемента в `items` вызови `tag, err := br.Exec()` и просуммируй `tag.RowsAffected()`.",
        codeSnippet: `batch := &pgx.Batch{}
for _, m := range items {
	batch.Queue("INSERT INTO metrics (service, value) VALUES ($1, $2)", m.Service, m.Value)
}
br := pool.SendBatch(ctx, batch)
defer br.Close()

var total int64
for range items {
	tag, err := br.Exec()
	if err != nil {
		return total, err
	}
	total += tag.RowsAffected()
}
return total, nil`,
      },
    ],
    solutionCode: `package pglevel2

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Metric struct {
	ID      int64   \`db:"id"\`
	Service string  \`db:"service"\`
	Value   float64 \`db:"value"\`
}

func ConnectPgxPool(ctx context.Context, dsn string) (*pgxpool.Pool, error) {
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		return nil, fmt.Errorf("parse pgx config: %w", err)
	}
	cfg.MaxConns = 32
	cfg.MinConns = 4
	cfg.MaxConnLifetime = 45 * time.Minute
	cfg.HealthCheckPeriod = 30 * time.Second

	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("new pgxpool: %w", err)
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("ping pgxpool: %w", err)
	}
	return pool, nil
}

func FetchActiveMetrics(ctx context.Context, pool *pgxpool.Pool, service string) ([]Metric, error) {
	rows, err := pool.Query(
		ctx,
		"SELECT id, service, value FROM metrics WHERE service = $1",
		service,
	)
	if err != nil {
		return nil, fmt.Errorf("query metrics: %w", err)
	}
	return pgx.CollectRows(rows, pgx.RowToStructByName[Metric])
}

func InsertMetricsBatch(ctx context.Context, pool *pgxpool.Pool, items []Metric) (int64, error) {
	if len(items) == 0 {
		return 0, nil
	}
	batch := &pgx.Batch{}
	for _, m := range items {
		batch.Queue("INSERT INTO metrics (service, value) VALUES ($1, $2)", m.Service, m.Value)
	}

	br := pool.SendBatch(ctx, batch)
	defer br.Close()

	var total int64
	for range items {
		tag, err := br.Exec()
		if err != nil {
			return total, fmt.Errorf("batch exec: %w", err)
		}
		total += tag.RowsAffected()
	}
	return total, nil
}
`,
    solutionExplanation:
      "`pgxpool.ParseConfig` даёт полный контроль над пулом, `pgx.CollectRows` избавляет от ручного `Scan`/`Close`/`Err`, а `pgx.Batch` упаковывает N вставок в один сетевой pipeline.",
  },
  {
    id: "m2-pg-level2-tx-transfer",
    moduleSlug: "postgres-levels",
    order: 4,
    title: "[PG Level 2] Банковский перевод: BeginTx + Deadlock-Free FOR UPDATE",
    subtitle: "Атомарная транзакция с defer tx.Rollback, упорядочиванием блокировок и защитой баланса",
    difficulty: "senior",
    xp: 220,
    estimatedMinutes: 22,
    levelBadge: "PG Level 2 · Tx",
    tags: ["pgx/v5", "transactions", "FOR UPDATE", "deadlock", "fintech"],
    kind: "go-test",
    scenario:
      "Два пользователя одновременно переводят деньги друг другу: `A → B` и `B → A`. Если одна транзакция заблокирует сначала A, потом B, а вторая — сначала B, потом A, Postgres словит **Deadlock (`40P01`)**! Реализуй `Transfer(ctx, pool, fromID, toID, amount)` с уровнем `pgx.ReadCommitted`, `defer tx.Rollback(ctx)`, строгой блокировкой счетов в возрастающем порядке `ID` (`SELECT balance FROM accounts WHERE id = $1 FOR UPDATE`), проверкой достаточности средств (`ErrInsufficientFunds`) и `tx.Commit(ctx)`.",
    requirements: [
      "Валидация входа: если `amount <= 0` или `fromID == toID` — верни `ErrInvalidTransfer` БЕЗ открытия транзакции.",
      "Открой транзакцию через `pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})` и сразу поставь `defer tx.Rollback(ctx)`.",
      "Заблокируй оба счёта запросом `SELECT balance FROM accounts WHERE id = $1 FOR UPDATE` строго в порядке `min(fromID, toID)` → `max(fromID, toID)`!",
      "Если любого счёта нет (`errors.Is(err, pgx.ErrNoRows)`) — верни `ErrAccountMissing`. Если баланс `fromID < amount` — верни `ErrInsufficientFunds` (транзакция откатится через `defer`!).",
      "Спиши `amount` с `fromID` (`UPDATE accounts SET balance = balance - $1 WHERE id = $2`), начисли на `toID` (`UPDATE accounts SET balance = balance + $1 WHERE id = $2`) и вызови `return tx.Commit(ctx)`.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package pgtx

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrInvalidTransfer   = errors.New("invalid transfer")
	ErrAccountMissing    = errors.New("account missing")
	ErrInsufficientFunds = errors.New("insufficient funds")
)

func Transfer(ctx context.Context, pool *pgxpool.Pool, fromID, toID, amount int64) error {
	_ = pgx.ErrNoRows
	// TODO: валидация, BeginTx + defer Rollback, FOR UPDATE в порядке min->max, проверка баланса, 2 UPDATE, Commit
	return errors.New("not implemented")
}
`,
    goTestCode: `package pgtx

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

type ledgerBackend struct {
	balances     map[int64]int64
	lastTx       *ledgerTx
	txOpened     int
}

type ledgerTx struct {
	b           *ledgerBackend
	staged      map[int64]int64
	lockOrder   []int64
	committed   bool
	rolledBack  bool
	isoLevel    pgx.TxIsoLevel
}

type intRow struct {
	val int64
	err error
}

func (r intRow) Scan(dest ...any) error {
	if r.err != nil {
		return r.err
	}
	*(dest[0].(*int64)) = r.val
	return nil
}

func (tx *ledgerTx) Begin(ctx context.Context) (pgx.Tx, error) { return nil, errors.New("nested") }
func (tx *ledgerTx) Commit(ctx context.Context) error {
	tx.committed = true
	for k, v := range tx.staged {
		tx.b.balances[k] = v
	}
	return nil
}
func (tx *ledgerTx) Rollback(ctx context.Context) error {
	if tx.committed {
		return pgx.ErrTxClosed
	}
	tx.rolledBack = true
	return nil
}
func (tx *ledgerTx) Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error) { return nil, nil }
func (tx *ledgerTx) SendBatch(ctx context.Context, b *pgx.Batch) pgx.BatchResults         { return nil }
func (tx *ledgerTx) QueryRow(ctx context.Context, sql string, args ...any) pgx.Row {
	upper := strings.ToUpper(sql)
	if !strings.Contains(upper, "FOR UPDATE") {
		return intRow{err: errors.New("missing FOR UPDATE lock")}
	}
	id := args[0].(int64)
	tx.lockOrder = append(tx.lockOrder, id)
	bal, ok := tx.staged[id]
	if !ok {
		return intRow{err: pgx.ErrNoRows}
	}
	return intRow{val: bal}
}
func (tx *ledgerTx) Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error) {
	amt := args[0].(int64)
	id := args[1].(int64)
	if strings.Contains(sql, "-") {
		tx.staged[id] -= amt
	} else if strings.Contains(sql, "+") {
		tx.staged[id] += amt
	}
	return pgconn.NewCommandTag("UPDATE 1", 1), nil
}

func (b *ledgerBackend) Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error) { return pgconn.CommandTag{}, nil }
func (b *ledgerBackend) Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)         { return nil, nil }
func (b *ledgerBackend) QueryRow(ctx context.Context, sql string, args ...any) pgx.Row                { return nil }
func (b *ledgerBackend) SendBatch(ctx context.Context, batch *pgx.Batch) pgx.BatchResults             { return nil }
func (b *ledgerBackend) Ping(ctx context.Context) error                                               { return nil }
func (b *ledgerBackend) BeginTx(ctx context.Context, opts pgx.TxOptions) (pgx.Tx, error) {
	b.txOpened++
	staged := make(map[int64]int64, len(b.balances))
	for k, v := range b.balances {
		staged[k] = v
	}
	tx := &ledgerTx{b: b, staged: staged, isoLevel: opts.IsoLevel}
	b.lastTx = tx
	return tx, nil
}

func TestTransfer_DeadlockFreeOrder(t *testing.T) {
	lb := &ledgerBackend{balances: map[int64]int64{10: 500, 20: 1000}}
	pgxpool.SetTestBackend(lb)
	pool, _ := pgxpool.New(context.Background(), "postgres://localhost/bank")

	// Переводим с большего ID (20) на меньший (10) -> блокировка должна идти 10, потом 20!
	if err := Transfer(context.Background(), pool, 20, 10, 300); err != nil {
		t.Fatalf("Transfer(20->10) failed: %v", err)
	}
	if len(lb.lastTx.lockOrder) != 2 || lb.lastTx.lockOrder[0] != 10 || lb.lastTx.lockOrder[1] != 20 {
		t.Fatalf("неверный порядок блокировки FOR UPDATE: %v, want [10 20] (защита от deadlock!)", lb.lastTx.lockOrder)
	}
	if lb.balances[20] != 700 || lb.balances[10] != 800 {
		t.Fatalf("balances = %v, want {10:800, 20:700}", lb.balances)
	}
	if !lb.lastTx.committed {
		t.Fatal("tx was not committed")
	}
}

func TestTransfer_InsufficientAndRollback(t *testing.T) {
	lb := &ledgerBackend{balances: map[int64]int64{1: 100, 2: 500}}
	pgxpool.SetTestBackend(lb)
	pool, _ := pgxpool.New(context.Background(), "postgres://localhost/bank")

	err := Transfer(context.Background(), pool, 1, 2, 250)
	if !errors.Is(err, ErrInsufficientFunds) {
		t.Fatalf("expected ErrInsufficientFunds, got %v", err)
	}
	if !lb.lastTx.rolledBack {
		t.Fatal("tx was not rolled back on error! Add defer tx.Rollback(ctx)")
	}
	if lb.balances[1] != 100 || lb.balances[2] != 500 {
		t.Fatalf("balances mutated on failed tx: %v", lb.balances)
	}

	// Валидация не должна открывать транзакцию
	before := lb.txOpened
	if err := Transfer(context.Background(), pool, 1, 1, 10); !errors.Is(err, ErrInvalidTransfer) {
		t.Fatalf("expected ErrInvalidTransfer for same ID, got %v", err)
	}
	if lb.txOpened != before {
		t.Fatal("не открывай транзакцию при невалидных аргументах!")
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Определи порядок блокировки",
        content:
          "Заведи `firstID, secondID := fromID, toID`. Если `firstID > secondID`, поменяй их местами: `firstID, secondID = secondID, firstID`. Так любые две конкурентные транзакции всегда блокируют сначала меньший ID.",
      },
      {
        level: 2,
        title: "Как узнать баланс именно fromID?",
        content:
          "Сохрани прочитанные балансы в переменные `firstBal` и `secondBal` (или `map[int64]int64`). После двух `SELECT ... FOR UPDATE` возьми `fromBalance := balances[fromID]` и проверь `if fromBalance < amount { return ErrInsufficientFunds }`.",
      },
      {
        level: 3,
        title: "Не забудь defer tx.Rollback(ctx)",
        content:
          "Сразу после `BeginTx` добавь `defer tx.Rollback(ctx)`. Если любой `QueryRow` вернул `pgx.ErrNoRows`, верни `ErrAccountMissing`.",
        codeSnippet: `tx, err := pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
if err != nil {
	return err
}
defer tx.Rollback(ctx)

ids := []int64{fromID, toID}
if ids[0] > ids[1] {
	ids[0], ids[1] = ids[1], ids[0]
}
balances := make(map[int64]int64, 2)
for _, id := range ids {
	var bal int64
	err := tx.QueryRow(ctx, "SELECT balance FROM accounts WHERE id = $1 FOR UPDATE", id).Scan(&bal)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrAccountMissing
	}
	if err != nil {
		return err
	}
	balances[id] = bal
}`,
      },
    ],
    solutionCode: `package pgtx

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrInvalidTransfer   = errors.New("invalid transfer")
	ErrAccountMissing    = errors.New("account missing")
	ErrInsufficientFunds = errors.New("insufficient funds")
)

func Transfer(ctx context.Context, pool *pgxpool.Pool, fromID, toID, amount int64) error {
	if amount <= 0 || fromID == toID {
		return ErrInvalidTransfer
	}

	tx, err := pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	order := [2]int64{fromID, toID}
	if order[0] > order[1] {
		order[0], order[1] = order[1], order[0]
	}

	balances := make(map[int64]int64, 2)
	for _, id := range order {
		var bal int64
		err := tx.QueryRow(ctx, "SELECT balance FROM accounts WHERE id = $1 FOR UPDATE", id).Scan(&bal)
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrAccountMissing
		}
		if err != nil {
			return fmt.Errorf("lock account %d: %w", id, err)
		}
		balances[id] = bal
	}

	if balances[fromID] < amount {
		return ErrInsufficientFunds
	}

	if _, err := tx.Exec(ctx, "UPDATE accounts SET balance = balance - $1 WHERE id = $2", amount, fromID); err != nil {
		return fmt.Errorf("debit: %w", err)
	}
	if _, err := tx.Exec(ctx, "UPDATE accounts SET balance = balance + $1 WHERE id = $2", amount, toID); err != nil {
		return fmt.Errorf("credit: %w", err)
	}

	return tx.Commit(ctx)
}
`,
    solutionExplanation:
      "Каноническое упорядочивание блокировок `[min, max]` математически исключает циклическое ожидание (deadlock) при встречных переводах. `defer tx.Rollback(ctx)` гарантирует откат на любом ошибочном возврате.",
  },
  {
    id: "m2-pg-level3-dynamic-filter-txmanager",
    moduleSlug: "postgres-levels",
    order: 5,
    title: "[PG Level 3] Динамический SQL Builder + TxManager в Context",
    subtitle: "Безопасный конструктор WHERE с $1, $2... и прокидывание транзакции через DBTX интерфейс",
    difficulty: "senior",
    xp: 230,
    estimatedMinutes: 25,
    levelBadge: "PG Level 3 · Arch",
    tags: ["postgres", "repository", "TxManager", "dynamic-sql", "context"],
    kind: "go-test",
    scenario:
      "В маркетплейсе фильтр товаров принимает 4 опциональных поля (`Category`, `MinPrice`, `MaxPrice`, `InStockOnly`), а создание заказа должно выполняться в одной транзакции через `TxManager`, не раскрывая `pgx.Tx` бизнес-логике. Реализуй: 1) `BuildProductQuery(f ProductFilter)` — собирает чистый SQL с правильной нумерацией `$1, $2, ...` и срезом `args`; 2) `TxManager.WithinTx` и `ConnFromContext` — прокидывание транзакции через приватный ключ контекста!",
    requirements: [
      "`BuildProductQuery(f ProductFilter) (string, []any)` начинает с `SELECT id, title, price FROM products`.",
      "Добавляет условия в `WHERE` (соединяя через ` AND `) в строгом порядке: если `f.Category != \"\"` → `category = $N`; если `f.MinPrice != nil` → `price >= $N`; если `f.MaxPrice != nil` → `price <= $N`; если `f.InStockOnly` → `stock > 0` (без параметра!).",
      "Если ни одно условие не задано — `WHERE` НЕ добавляется. В конце всегда ` ORDER BY id ASC` (а если `f.Limit > 0` — ещё и ` LIMIT $N` с аргументом `f.Limit`).",
      "`TxManager.WithinTx(ctx, fn)`: открывает транзакцию через `m.pool.Begin(ctx)`, кладёт `tx` в контекст через приватный тип ключа `txCtxKey{}`, вызывает `fn(txCtx)`. При ошибке или панике — откатывает `tx`, при успехе — делает `tx.Commit(ctx)`.",
      "`ConnFromContext(ctx, fallback DBTX) DBTX`: если в `ctx` лежит `pgx.Tx` — возвращает её, иначе возвращает `fallback`.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package pglevel3

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

type DBTX interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

type ProductFilter struct {
	Category    string
	MinPrice    *int64
	MaxPrice    *int64
	InStockOnly bool
	Limit       int
}

func BuildProductQuery(f ProductFilter) (string, []any) {
	_ = fmt.Sprintf
	_ = strings.Join
	// TODO: собери параметризованный SQL с нумерацией $1, $2...
	return "", nil
}

type txCtxKey struct{}

type TxManager struct {
	pool *pgxpool.Pool
}

func NewTxManager(pool *pgxpool.Pool) *TxManager {
	return &TxManager{pool: pool}
}

func (m *TxManager) WithinTx(ctx context.Context, fn func(ctx context.Context) error) error {
	// TODO: Begin -> положить tx в ctx -> вызвать fn -> Commit или Rollback
	return errors.New("not implemented")
}

func ConnFromContext(ctx context.Context, fallback DBTX) DBTX {
	// TODO: верни pgx.Tx из ctx если есть, иначе fallback
	return fallback
}
`,
    goTestCode: `package pglevel3

import (
	"context"
	"errors"
	"reflect"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

func ptr(v int64) *int64 { return &v }

func TestBuildProductQuery(t *testing.T) {
	q, args := BuildProductQuery(ProductFilter{})
	wantQ := "SELECT id, title, price FROM products ORDER BY id ASC"
	if q != wantQ || len(args) != 0 {
		t.Fatalf("empty filter: got %q args=%v, want %q args=[]", q, args, wantQ)
	}

	q2, args2 := BuildProductQuery(ProductFilter{
		Category:    "laptops",
		MinPrice:    ptr(50000),
		InStockOnly: true,
		Limit:       20,
	})
	wantQ2 := "SELECT id, title, price FROM products WHERE category = $1 AND price >= $2 AND stock > 0 ORDER BY id ASC LIMIT $3"
	wantArgs2 := []any{"laptops", int64(50000), 20}
	if q2 != wantQ2 || !reflect.DeepEqual(args2, wantArgs2) {
		t.Fatalf("full filter: got %q args=%v, want %q args=%v", q2, args2, wantQ2, wantArgs2)
	}

	q3, args3 := BuildProductQuery(ProductFilter{MaxPrice: ptr(1000)})
	wantQ3 := "SELECT id, title, price FROM products WHERE price <= $1 ORDER BY id ASC"
	if q3 != wantQ3 || !reflect.DeepEqual(args3, []any{int64(1000)}) {
		t.Fatalf("maxPrice only: got %q args=%v, want %q", q3, args3, wantQ3)
	}
}

type stubTx struct {
	committed  bool
	rolledBack bool
	execCount  int
}

func (s *stubTx) Begin(ctx context.Context) (pgx.Tx, error)  { return nil, nil }
func (s *stubTx) Commit(ctx context.Context) error           { s.committed = true; return nil }
func (s *stubTx) Rollback(ctx context.Context) error         { if !s.committed { s.rolledBack = true }; return nil }
func (s *stubTx) Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error) { return nil, nil }
func (s *stubTx) QueryRow(ctx context.Context, sql string, args ...any) pgx.Row        { return nil }
func (s *stubTx) SendBatch(ctx context.Context, b *pgx.Batch) pgx.BatchResults         { return nil }
func (s *stubTx) Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error) {
	s.execCount++
	return pgconn.NewCommandTag("OK", 1), nil
}

type stubPoolBackend struct {
	lastTx *stubTx
}

func (b *stubPoolBackend) Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error) { return pgconn.CommandTag{}, nil }
func (b *stubPoolBackend) Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)         { return nil, nil }
func (b *stubPoolBackend) QueryRow(ctx context.Context, sql string, args ...any) pgx.Row                { return nil }
func (b *stubPoolBackend) SendBatch(ctx context.Context, batch *pgx.Batch) pgx.BatchResults             { return nil }
func (b *stubPoolBackend) Ping(ctx context.Context) error                                               { return nil }
func (b *stubPoolBackend) BeginTx(ctx context.Context, opts pgx.TxOptions) (pgx.Tx, error) {
	b.lastTx = &stubTx{}
	return b.lastTx, nil
}

func TestTxManager_WithinTxAndConnFromContext(t *testing.T) {
	b := &stubPoolBackend{}
	pgxpool.SetTestBackend(b)
	pool, _ := pgxpool.New(context.Background(), "postgres://localhost/shop")
	mgr := NewTxManager(pool)

	// Вне транзакции возвращается fallback (pool)
	if got := ConnFromContext(context.Background(), pool); got != pool {
		t.Fatal("outside tx ConnFromContext must return fallback pool")
	}

	// Успешная транзакция
	err := mgr.WithinTx(context.Background(), func(ctx context.Context) error {
		conn := ConnFromContext(ctx, pool)
		if conn == pool {
			t.Fatal("inside WithinTx ConnFromContext must return pgx.Tx, not pool")
		}
		_, err := conn.Exec(ctx, "INSERT INTO orders VALUES (1)")
		return err
	})
	if err != nil {
		t.Fatalf("WithinTx failed: %v", err)
	}
	if !b.lastTx.committed || b.lastTx.execCount != 1 {
		t.Fatalf("expected commit and 1 exec, got committed=%v exec=%d", b.lastTx.committed, b.lastTx.execCount)
	}

	// Ошибка внутри fn -> откат!
	err = mgr.WithinTx(context.Background(), func(ctx context.Context) error {
		return errors.New("boom")
	})
	if err == nil || !b.lastTx.rolledBack || b.lastTx.committed {
		t.Fatalf("expected rollback on fn error, got err=%v rolledBack=%v committed=%v", err, b.lastTx.rolledBack, b.lastTx.committed)
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Динамическая нумерация $N",
        content:
          "Держи слайс условий `conds := []string{}` и слайс аргументов `args := []any{}`. Номер следующего плейсхолдера — это всегда `len(args) + 1`!",
      },
      {
        level: 2,
        title: "Сборка финального SQL",
        content:
          "Начни с `var sb strings.Builder; sb.WriteString(\"SELECT id, title, price FROM products\")`. Если `len(conds) > 0`, допиши `\" WHERE \" + strings.Join(conds, \" AND \")`. Потом `\" ORDER BY id ASC\"`, и если `f.Limit > 0` — `fmt.Sprintf(\" LIMIT $%d\", len(args)+1)`.",
      },
      {
        level: 3,
        title: "TxManager.WithinTx",
        content:
          "Открой транзакцию `tx, err := m.pool.Begin(ctx)`, сделай `defer tx.Rollback(ctx)`, положи `txCtx := context.WithValue(ctx, txCtxKey{}, tx)`, вызови `if err := fn(txCtx); err != nil { return err }`, и в конце `return tx.Commit(ctx)`.",
      },
    ],
    solutionCode: `package pglevel3

import (
	"context"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

type DBTX interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

type ProductFilter struct {
	Category    string
	MinPrice    *int64
	MaxPrice    *int64
	InStockOnly bool
	Limit       int
}

func BuildProductQuery(f ProductFilter) (string, []any) {
	var conds []string
	var args []any

	if f.Category != "" {
		args = append(args, f.Category)
		conds = append(conds, fmt.Sprintf("category = $%d", len(args)))
	}
	if f.MinPrice != nil {
		args = append(args, *f.MinPrice)
		conds = append(conds, fmt.Sprintf("price >= $%d", len(args)))
	}
	if f.MaxPrice != nil {
		args = append(args, *f.MaxPrice)
		conds = append(conds, fmt.Sprintf("price <= $%d", len(args)))
	}
	if f.InStockOnly {
		conds = append(conds, "stock > 0")
	}

	var sb strings.Builder
	sb.WriteString("SELECT id, title, price FROM products")
	if len(conds) > 0 {
		sb.WriteString(" WHERE ")
		sb.WriteString(strings.Join(conds, " AND "))
	}
	sb.WriteString(" ORDER BY id ASC")
	if f.Limit > 0 {
		args = append(args, f.Limit)
		sb.WriteString(fmt.Sprintf(" LIMIT $%d", len(args)))
	}
	return sb.String(), args
}

type txCtxKey struct{}

type TxManager struct {
	pool *pgxpool.Pool
}

func NewTxManager(pool *pgxpool.Pool) *TxManager {
	return &TxManager{pool: pool}
}

func (m *TxManager) WithinTx(ctx context.Context, fn func(ctx context.Context) error) error {
	tx, err := m.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	txCtx := context.WithValue(ctx, txCtxKey{}, tx)
	if err := fn(txCtx); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func ConnFromContext(ctx context.Context, fallback DBTX) DBTX {
	if tx, ok := ctx.Value(txCtxKey{}).(pgx.Tx); ok && tx != nil {
		return tx
	}
	return fallback
}
`,
    solutionExplanation:
      "`BuildProductQuery` безопасно генерирует `$1, $2...` без единой возможности SQL-инъекции, а `TxManager` + `DBTX` — один из лучших паттернов Clean Architecture в Go для координации транзакций между несколькими репозиториями.",
  },
  {
    id: "m2-pg-level3-skip-locked-queue",
    moduleSlug: "postgres-levels",
    order: 6,
    title: "[PG Level 3] Воркер-очередь на FOR UPDATE SKIP LOCKED",
    subtitle: "Напиши конкурентный ClaimJobs SQL + Go-обработчик Outbox-воркера без двойной доставки",
    difficulty: "senior",
    xp: 210,
    estimatedMinutes: 20,
    levelBadge: "PG Level 3 · Queue",
    tags: ["postgres", "SKIP LOCKED", "outbox", "workers", "pgx/v5"],
    kind: "go-test",
    scenario:
      "В кластере работают 12 подов воркера уведомлений, все они читают одну таблицу `outbox_jobs (id, topic, payload, status, created_at)`. Реализуй `ClaimPendingJobs(ctx, pool, batchSize)` — внутри транзакции воркер выбирает до `batchSize` задач со статусом `'pending'` используя **`FOR UPDATE SKIP LOCKED`**, переводит их в `'processing'`, возвращает список `[]Job`, а затем `ProcessBatch` обрабатывает их и помечает как `'done'` или `'failed'`!",
    requirements: [
      "Константа `ClaimJobsQuery` должна содержать `UPDATE outbox_jobs`, `SET status = 'processing'`, подзапрос с `WHERE status = 'pending'`, `LIMIT $1`, `FOR UPDATE SKIP LOCKED` и `RETURNING id, topic, payload`.",
      "`ClaimPendingJobs(ctx, pool, batchSize)`: если `batchSize <= 0`, сразу верни `(nil, nil)`. Иначе выполни `pool.Query(ctx, ClaimJobsQuery, batchSize)` и собери результат через `pgx.CollectRows(rows, pgx.RowToStructByName[Job])`.",
      "`ProcessBatch(ctx, pool, batchSize, handler)`: забирает пачку через `ClaimPendingJobs`. Для каждой задачи вызывает `handler(ctx, job)`: при `err == nil` выполняет `UPDATE outbox_jobs SET status = 'done' WHERE id = $1`, при ошибке — `UPDATE outbox_jobs SET status = 'failed' WHERE id = $1` и продолжает остальные задачи! Возвращает `(succeeded, failed, err)` (где `err != nil` только если сломался сам `ClaimPendingJobs` или `Exec`).",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package outbox

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Job struct {
	ID      int64  \`db:"id"\`
	Topic   string \`db:"topic"\`
	Payload string \`db:"payload"\`
}

// TODO: допиши корректный SQL-запрос с FOR UPDATE SKIP LOCKED и RETURNING id, topic, payload
const ClaimJobsQuery = \`
UPDATE outbox_jobs
SET status = 'processing'
WHERE id IN (
    SELECT id FROM outbox_jobs
    WHERE status = 'pending'
    ORDER BY created_at
    LIMIT $1
)
RETURNING id, topic, payload
\`

func ClaimPendingJobs(ctx context.Context, pool *pgxpool.Pool, batchSize int) ([]Job, error) {
	_ = pgx.ErrNoRows
	// TODO: выполни ClaimJobsQuery и собери []Job через pgx.CollectRows
	return nil, errors.New("not implemented")
}

func ProcessBatch(
	ctx context.Context,
	pool *pgxpool.Pool,
	batchSize int,
	handler func(context.Context, Job) error,
) (succeeded int, failed int, err error) {
	// TODO: забери пачку, обработай каждую задачу, обнови статус на 'done' или 'failed'
	return 0, 0, errors.New("not implemented")
}
`,
    goTestCode: `package outbox

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

type jobRows struct {
	data [][]any
	idx  int
}

func (r *jobRows) Close()                                    {}
func (r *jobRows) Err() error                                { return nil }
func (r *jobRows) CommandTag() pgconn.CommandTag             { return pgconn.NewCommandTag("UPDATE", int64(len(r.data))) }
func (r *jobRows) FieldDescriptions() []pgx.FieldDescription {
	return []pgx.FieldDescription{{Name: "id"}, {Name: "topic"}, {Name: "payload"}}
}
func (r *jobRows) Next() bool                { r.idx++; return r.idx <= len(r.data) }
func (r *jobRows) Scan(dest ...any) error    { return nil }
func (r *jobRows) Values() ([]any, error)    { return r.data[r.idx-1], nil }

type queueBackend struct {
	statuses map[int64]string
	lastSQL  string
}

func (q *queueBackend) Ping(ctx context.Context) error { return nil }
func (q *queueBackend) QueryRow(ctx context.Context, sql string, args ...any) pgx.Row { return nil }
func (q *queueBackend) BeginTx(ctx context.Context, opts pgx.TxOptions) (pgx.Tx, error) { return nil, nil }
func (q *queueBackend) SendBatch(ctx context.Context, b *pgx.Batch) pgx.BatchResults { return nil }
func (q *queueBackend) Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error) {
	q.lastSQL = sql
	upper := strings.ToUpper(sql)
	if !strings.Contains(upper, "FOR UPDATE SKIP LOCKED") {
		return nil, errors.New("SQL must use FOR UPDATE SKIP LOCKED to avoid worker contention")
	}
	if !strings.Contains(upper, "RETURNING") {
		return nil, errors.New("SQL must use RETURNING id, topic, payload")
	}
	return &jobRows{
		data: [][]any{
			{int64(1), "email", "to:a@b.com"},
			{int64(2), "sms", "phone:+123"},
			{int64(3), "push", "uid:7"},
		},
	}, nil
}
func (q *queueBackend) Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error) {
	id := args[0].(int64)
	if strings.Contains(sql, "'done'") {
		q.statuses[id] = "done"
	} else if strings.Contains(sql, "'failed'") {
		q.statuses[id] = "failed"
	}
	return pgconn.NewCommandTag("UPDATE 1", 1), nil
}

func TestOutboxWorker_SkipLockedAndProcess(t *testing.T) {
	qb := &queueBackend{statuses: map[int64]string{}}
	pgxpool.SetTestBackend(qb)
	pool, _ := pgxpool.New(context.Background(), "postgres://localhost/outbox")

	okCnt, failCnt, err := ProcessBatch(context.Background(), pool, 10, func(ctx context.Context, j Job) error {
		if j.ID == 2 {
			return errors.New("sms gateway timeout")
		}
		return nil
	})
	if err != nil {
		t.Fatalf("ProcessBatch err: %v", err)
	}
	if okCnt != 2 || failCnt != 1 {
		t.Fatalf("got ok=%d fail=%d, want ok=2 fail=1", okCnt, failCnt)
	}
	if qb.statuses[1] != "done" || qb.statuses[2] != "failed" || qb.statuses[3] != "done" {
		t.Fatalf("unexpected statuses: %v", qb.statuses)
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Добавь FOR UPDATE SKIP LOCKED в подзапрос",
        content:
          "В `ClaimJobsQuery` сразу после `LIMIT $1` внутри подзапроса допиши `FOR UPDATE SKIP LOCKED`. Это позволит нескольким воркерам забирать непересекающиеся пачки задач атомарно.",
      },
      {
        level: 2,
        title: "ClaimPendingJobs через CollectRows",
        content:
          "Проверь `if batchSize <= 0 { return nil, nil }`, сделай `pool.Query(ctx, ClaimJobsQuery, batchSize)` и верни `pgx.CollectRows(rows, pgx.RowToStructByName[Job])`.",
      },
      {
        level: 3,
        title: "Обработка ошибок хендлера в ProcessBatch",
        content:
          "Ошибка `handler(ctx, job)` НЕ должна прерывать батч: обнови статус конкретной задачи на `'failed'`, увеличь `failed++` и перейди к следующей задаче!",
      },
    ],
    solutionCode: `package outbox

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Job struct {
	ID      int64  \`db:"id"\`
	Topic   string \`db:"topic"\`
	Payload string \`db:"payload"\`
}

const ClaimJobsQuery = \`
UPDATE outbox_jobs
SET status = 'processing'
WHERE id IN (
    SELECT id FROM outbox_jobs
    WHERE status = 'pending'
    ORDER BY created_at
    LIMIT $1
    FOR UPDATE SKIP LOCKED
)
RETURNING id, topic, payload
\`

func ClaimPendingJobs(ctx context.Context, pool *pgxpool.Pool, batchSize int) ([]Job, error) {
	if batchSize <= 0 {
		return nil, nil
	}
	rows, err := pool.Query(ctx, ClaimJobsQuery, batchSize)
	if err != nil {
		return nil, fmt.Errorf("claim jobs: %w", err)
	}
	return pgx.CollectRows(rows, pgx.RowToStructByName[Job])
}

func ProcessBatch(
	ctx context.Context,
	pool *pgxpool.Pool,
	batchSize int,
	handler func(context.Context, Job) error,
) (succeeded int, failed int, err error) {
	jobs, err := ClaimPendingJobs(ctx, pool, batchSize)
	if err != nil {
		return 0, 0, err
	}

	for _, job := range jobs {
		if hErr := handler(ctx, job); hErr != nil {
			if _, uErr := pool.Exec(ctx, "UPDATE outbox_jobs SET status = 'failed' WHERE id = $1", job.ID); uErr != nil {
				return succeeded, failed, fmt.Errorf("mark job %d failed: %w", job.ID, uErr)
			}
			failed++
			continue
		}
		if _, uErr := pool.Exec(ctx, "UPDATE outbox_jobs SET status = 'done' WHERE id = $1", job.ID); uErr != nil {
			return succeeded, failed, fmt.Errorf("mark job %d done: %w", job.ID, uErr)
		}
		succeeded++
	}
	return succeeded, failed, nil
}
`,
    solutionExplanation:
      "`UPDATE ... WHERE id IN (SELECT ... FOR UPDATE SKIP LOCKED) RETURNING ...` — атомарный и неблокирующий способ забрать пачку задач из PostgreSQL в распределённом воркере.",
  },
  {
    id: "m2-pg-level4-pgbouncer-retry",
    moduleSlug: "postgres-levels",
    order: 7,
    title: "[PG Level 4] PgBouncer Pool + Retry на SQLSTATE 40001 / 40P01",
    subtitle: "Отключение prepared statements для PgBouncer и контекстно-безопасный exponential backoff",
    difficulty: "staff",
    xp: 260,
    estimatedMinutes: 25,
    levelBadge: "PG Level 4 · Staff",
    tags: ["pgbouncer", "pgconn.PgError", "40001", "retry", "backoff"],
    kind: "go-test",
    scenario:
      "Ваш высоконагруженный сервис переехал за **PgBouncer в режиме Transaction Pooling** и использует `Serializable` транзакции. Нужно: 1) в `NewPgBouncerPool` настроить `pgxpool` так, чтобы PgBouncer не падал с ошибкой `prepared statement does not exist`; 2) в `IsRetryablePgErr` определить, является ли ошибка (включая обёрнутую через `%w`!) ретраибельной (`40001` или `40P01`); 3) в `WithPgRetry` выполнить операцию до `maxAttempts` раз с экспоненциальной задержкой (`baseDelay * 2^attempt`), прерываясь мгновенно при отмене `ctx`!",
    requirements: [
      "`NewPgBouncerPool(ctx, dsn)`: парсит DSN, выставляет `cfg.ConnConfig.DefaultQueryExecMode = pgx.QueryExecModeSimpleProtocol` (или `pgx.QueryExecModeCacheDescribe`), `cfg.MaxConns = 20`, `cfg.MaxConnLifetime = 15 * time.Minute`, создаёт пул и пингует его.",
      "`IsRetryablePgErr(err error) bool`: извлекает `*pgconn.PgError` через `errors.As` и возвращает `true` только для кодов `\"40001\"` (serialization_failure) и `\"40P01\"` (deadlock_detected).",
      "`WithPgRetry(ctx, maxAttempts, baseDelay, op)`: если `maxAttempts < 1`, считать `1`. Вызывает `op(ctx)`. Если `err == nil` — возвращает `nil`. Если `!IsRetryablePgErr(err)` (например `23505` unique violation!) — СРАЗУ возвращает `err` без повтора!",
      "Между попытками ждёт `delay := baseDelay << attempt` через `time.NewTimer(delay)` + `select` на `<-ctx.Done()` и `<-timer.C` (не забывай `timer.Stop()`!). При отмене контекста возвращает `ctx.Err()`.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package pgresilience

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

func NewPgBouncerPool(ctx context.Context, dsn string) (*pgxpool.Pool, error) {
	_ = pgx.QueryExecModeSimpleProtocol
	// TODO: настрой pgxpool под PgBouncer Transaction mode (DefaultQueryExecMode, MaxConns=20, Lifetime=15m) + Ping
	return nil, errors.New("not implemented")
}

func IsRetryablePgErr(err error) bool {
	var pgErr *pgconn.PgError
	_ = pgErr
	// TODO: errors.As + проверка SQLSTATE 40001 и 40P01
	return false
}

func WithPgRetry(
	ctx context.Context,
	maxAttempts int,
	baseDelay time.Duration,
	op func(context.Context) error,
) error {
	// TODO: цикл попыток, мгновенный выход на не-ретраибельных ошибках, select с ctx.Done() и backoff
	return errors.New("not implemented")
}
`,
    goTestCode: `package pgresilience

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestNewPgBouncerPool(t *testing.T) {
	pgxpool.SetTestBackend(nil)
	pool, err := NewPgBouncerPool(context.Background(), "postgres://app:pass@pgbouncer:6432/prod")
	if err != nil {
		t.Fatalf("NewPgBouncerPool err: %v", err)
	}
	defer pool.Close()

	mode := pool.Config().ConnConfig.DefaultQueryExecMode
	if mode != pgx.QueryExecModeSimpleProtocol && mode != pgx.QueryExecModeCacheDescribe {
		t.Fatalf("DefaultQueryExecMode = %v: PgBouncer Transaction mode требует SimpleProtocol или CacheDescribe!", mode)
	}
	if pool.Config().MaxConns != 20 || pool.Config().MaxConnLifetime != 15*time.Minute {
		t.Fatalf("unexpected pool tuning: MaxConns=%d Lifetime=%v", pool.Config().MaxConns, pool.Config().MaxConnLifetime)
	}
}

func TestIsRetryablePgErr(t *testing.T) {
	if !IsRetryablePgErr(fmt.Errorf("commit tx: %w", &pgconn.PgError{Code: "40001"})) {
		t.Fatal("40001 must be retryable even when wrapped")
	}
	if !IsRetryablePgErr(&pgconn.PgError{Code: "40P01"}) {
		t.Fatal("40P01 must be retryable")
	}
	if IsRetryablePgErr(&pgconn.PgError{Code: "23505"}) {
		t.Fatal("23505 unique_violation must NOT be retried")
	}
	if IsRetryablePgErr(errors.New("random error")) {
		t.Fatal("plain error must NOT be retried")
	}
}

func TestWithPgRetry_SuccessAndNoRetryOn23505(t *testing.T) {
	attempts := 0
	err := WithPgRetry(context.Background(), 4, 2*time.Millisecond, func(ctx context.Context) error {
		attempts++
		if attempts < 3 {
			return fmt.Errorf("tx: %w", &pgconn.PgError{Code: "40001", Message: "could not serialize"})
		}
		return nil
	})
	if err != nil || attempts != 3 {
		t.Fatalf("got err=%v attempts=%d, want nil & 3", err, attempts)
	}

	// Unique violation (23505) не должен повторяться
	uniqAttempts := 0
	uniqErr := &pgconn.PgError{Code: "23505", Message: "duplicate key"}
	err = WithPgRetry(context.Background(), 5, time.Millisecond, func(ctx context.Context) error {
		uniqAttempts++
		return uniqErr
	})
	if !errors.Is(err, uniqErr) || uniqAttempts != 1 {
		t.Fatalf("23505 retried %d times (want 1)", uniqAttempts)
	}
}

func TestWithPgRetry_RespectsContextCancel(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Millisecond)
	defer cancel()

	start := time.Now()
	err := WithPgRetry(ctx, 5, 2*time.Second, func(ctx context.Context) error {
		return &pgconn.PgError{Code: "40P01"}
	})
	elapsed := time.Since(start)
	if !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("expected DeadlineExceeded, got %v", err)
	}
	if elapsed > 200*time.Millisecond {
		t.Fatalf("backoff не уважает ctx.Done()! Ждал %v вместо ~20ms", elapsed)
	}
}
`,
    hints: [
      {
        level: 1,
        title: "PgBouncer Config",
        content:
          "После `cfg, err := pgxpool.ParseConfig(dsn)` установи `cfg.ConnConfig.DefaultQueryExecMode = pgx.QueryExecModeSimpleProtocol`, `cfg.MaxConns = 20`, `cfg.MaxConnLifetime = 15 * time.Minute`.",
      },
      {
        level: 2,
        title: "Разбор pgconn.PgError",
        content:
          "Используй `var pgErr *pgconn.PgError; if !errors.As(err, &pgErr) { return false }; return pgErr.Code == \"40001\" || pgErr.Code == \"40P01\"`.",
      },
      {
        level: 3,
        title: "Таймер с отменой контекста в цикле ретраев",
        content:
          "На последней попытке (`attempt == maxAttempts-1`) не спи, сразу возвращай ошибку! На остальных используй `timer := time.NewTimer(baseDelay << attempt)` и `select`.",
        codeSnippet: `var lastErr error
for attempt := 0; attempt < maxAttempts; attempt++ {
	if err := ctx.Err(); err != nil {
		return err
	}
	lastErr = op(ctx)
	if lastErr == nil || !IsRetryablePgErr(lastErr) {
		return lastErr
	}
	if attempt == maxAttempts-1 {
		break
	}
	timer := time.NewTimer(baseDelay << attempt)
	select {
	case <-ctx.Done():
		timer.Stop()
		return ctx.Err()
	case <-timer.C:
	}
}
return lastErr`,
      },
    ],
    solutionCode: `package pgresilience

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

func NewPgBouncerPool(ctx context.Context, dsn string) (*pgxpool.Pool, error) {
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		return nil, fmt.Errorf("parse config: %w", err)
	}
	cfg.ConnConfig.DefaultQueryExecMode = pgx.QueryExecModeSimpleProtocol
	cfg.MaxConns = 20
	cfg.MaxConnLifetime = 15 * time.Minute

	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("new pool: %w", err)
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("ping pool: %w", err)
	}
	return pool, nil
}

func IsRetryablePgErr(err error) bool {
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) {
		return false
	}
	return pgErr.Code == "40001" || pgErr.Code == "40P01"
}

func WithPgRetry(
	ctx context.Context,
	maxAttempts int,
	baseDelay time.Duration,
	op func(context.Context) error,
) error {
	if maxAttempts < 1 {
		maxAttempts = 1
	}

	var lastErr error
	for attempt := 0; attempt < maxAttempts; attempt++ {
		if err := ctx.Err(); err != nil {
			return err
		}
		lastErr = op(ctx)
		if lastErr == nil || !IsRetryablePgErr(lastErr) {
			return lastErr
		}
		if attempt == maxAttempts-1 {
			break
		}

		delay := baseDelay << attempt
		timer := time.NewTimer(delay)
		select {
		case <-ctx.Done():
			timer.Stop()
			return ctx.Err()
		case <-timer.C:
		}
	}
	return lastErr
}
`,
    solutionExplanation:
      "Это реальный продакшн-код уровня Staff: PgBouncer-совместимый `QueryExecMode`, точная фильтрация SQLSTATE, и retry-механизм, который не блокирует горутину после отмены контекста.",
  },
];
