export interface SandboxTemplate {
  id: string;
  title: string;
  badge: string;
  description: string;
  code: string;
}

export const SANDBOX_TEMPLATES: SandboxTemplate[] = [
  {
    id: "map-gotchas",
    title: "Map & For-Range Эксперименты",
    badge: "Core Go",
    description: "Preallocation, компактизация, детерминированный обход и Go 1.22 range по int",
    code: `package main

import (
	"fmt"
	"slices"
)

type Metric struct {
	Name  string
	Count int
}

func main() {
	// 1. Go 1.22+: range по целому числу
	metrics := make([]Metric, 0, 3)
	for i := range 3 {
		metrics = append(metrics, Metric{Name: fmt.Sprintf("svc-%d", i), Count: i + 1})
	}

	// 2. Мутация слайса структур — только по индексу!
	for i := range metrics {
		metrics[i].Count *= 10
	}
	fmt.Println("После мутации:", metrics)

	// 3. Детерминированный обход map
	scores := map[string]int{"pgx": 100, "grpc": 95, "net/http": 90}
	keys := make([]string, 0, len(scores))
	for k := range scores {
		keys = append(keys, k)
	}
	slices.Sort(keys)

	for _, k := range keys {
		fmt.Printf("  %s => %d\\n", k, scores[k])
	}
}
`,
  },
  {
    id: "pgx-pool-demo",
    title: "pgxpool + PgBouncer Config Demo",
    badge: "PostgreSQL",
    description: "Реальные импорты github.com/jackc/pgx/v5/pgxpool с локальной компиляцией",
    code: `package main

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

func main() {
	cfg, err := pgxpool.ParseConfig("postgres://app:pass@pgbouncer:6432/prod?sslmode=require")
	if err != nil {
		panic(err)
	}
	cfg.MaxConns = 32
	cfg.MinConns = 4
	cfg.MaxConnLifetime = 30 * time.Minute
	cfg.ConnConfig.DefaultQueryExecMode = pgx.QueryExecModeSimpleProtocol

	pool, err := pgxpool.NewWithConfig(context.Background(), cfg)
	if err != nil {
		panic(err)
	}
	defer pool.Close()

	fmt.Printf("Pool ready! MaxConns=%d MinConns=%d Mode=%d\\n",
		pool.Config().MaxConns,
		pool.Config().MinConns,
		pool.Config().ConnConfig.DefaultQueryExecMode,
	)
}
`,
  },
  {
    id: "http-httptest",
    title: "Go 1.22 HTTP API + httptest",
    badge: "HTTP",
    description: "Запусти реальный HTTP-роутер Go 1.22 и протестируй его через httptest",
    code: `package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
)

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/v1/users/{id}", func(w http.ResponseWriter, r *http.Request) {
		id := r.PathValue("id")
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]string{
			"user_id": id,
			"status":  "active",
		})
	})

	req := httptest.NewRequest(http.MethodGet, "/api/v1/users/42", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	fmt.Printf("Status: %d\\nBody: %s", rec.Code, rec.Body.String())
}
`,
  },
  {
    id: "grpc-status-md",
    title: "gRPC Metadata & Status Codes",
    badge: "gRPC",
    description: "Работа с google.golang.org/grpc/metadata, codes и status",
    code: `package main

import (
	"context"
	"fmt"

	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
)

func main() {
	ctx := metadata.NewIncomingContext(
		context.Background(),
		metadata.Pairs("authorization", "Bearer secret-jwt", "x-request-id", "req-991"),
	)

	if md, ok := metadata.FromIncomingContext(ctx); ok {
		fmt.Println("Auth header:", md.Get("authorization"))
		fmt.Println("Request ID:", md.Get("x-request-id"))
	}

	err := status.Errorf(codes.AlreadyExists, "order %s already processed", "ord-777")
	fmt.Println("gRPC Error:", err)
	fmt.Println("Parsed Code:", status.Code(err))
}
`,
  },
  {
    id: "race-demo",
    title: "Демо Race Detector (-race)",
    badge: "Concurrency",
    description: "Включи переключатель -race, чтобы поймать гонку, а затем почини её через sync.Mutex!",
    code: `package main

import (
	"fmt"
	"sync"
)

func main() {
	var mu sync.Mutex
	counts := make(map[string]int)
	var wg sync.WaitGroup

	for i := range 20 {
		wg.Add(1)
		go func(id int) {
			defer wg.Done()
			// Попробуй закомментировать mu.Lock()/Unlock() и запустить с -race!
			mu.Lock()
			counts["hits"]++
			mu.Unlock()
		}(i)
	}

	wg.Wait()
	fmt.Println("Total hits:", counts["hits"])
}
`,
  },
];

export interface CheatSheetSection {
  id: string;
  title: string;
  badge: string;
  description: string;
  headers: string[];
  rows: string[][];
}

export const CHEATSHEET_SECTIONS: CheatSheetSection[] = [
  {
    id: "pg-levels-matrix",
    title: "PostgreSQL в Go: Сравнение уровней Level 1 → Level 4",
    badge: "PostgreSQL",
    description: "Выбор правильного стека и паттернов под масштаб вашего сервиса",
    headers: ["Уровень", "Стек", "Ключевые фичи", "Когда использовать"],
    rows: [
      [
        "Level 1",
        "database/sql + pgx/v5/stdlib",
        "SetMaxOpenConns, PingContext, sql.Null*, defer rows.Close(), rows.Err()",
        "Простые CRUD, библиотеки с поддержкой разных СУБД",
      ],
      [
        "Level 2",
        "Нативный pgx/v5 + pgxpool",
        "Бинарный протокол, CollectRows[T], pgx.Batch, CopyFrom, BeginTx + defer Rollback",
        "Высоконагруженные сервисы на PostgreSQL (быстрее на 20–40%)",
      ],
      [
        "Level 3",
        "sqlc / squirrel + DBTX / TxManager",
        "Типобезопасная кодогенерация из SQL, динамические $N фильтры, FOR UPDATE SKIP LOCKED",
        "Крупные микросервисы, чистая архитектура, очереди воркеров",
      ],
      [
        "Level 4",
        "PgBouncer + Retry + Outbox",
        "QueryExecModeSimpleProtocol / CacheDescribe, SQLSTATE 40001/40P01 backoff, Transactional Outbox",
        "Highload продакшн в Kubernetes, финтех, строгая консистентность",
      ],
    ],
  },
  {
    id: "pg-sqlstate-map",
    title: "Коды PostgreSQL (SQLSTATE) → HTTP & gRPC коды",
    badge: "Errors",
    description: "Никогда не парси текст ошибок Postgres — проверяй pgconn.PgError.Code!",
    headers: ["SQLSTATE / Ошибка", "Причина", "HTTP Status", "gRPC Code", "Retry?"],
    rows: [
      ["pgx.ErrNoRows / sql.ErrNoRows", "Строка не найдена", "404 Not Found", "codes.NotFound", "Нет"],
      ["23505 (unique_violation)", "Нарушен UNIQUE / PK индекс", "409 Conflict", "codes.AlreadyExists", "Нет"],
      ["23503 (foreign_key_violation)", "Связанная запись не существует", "400 / 422", "codes.InvalidArgument", "Нет"],
      ["23514 (check_violation)", "Нарушен CHECK constraint", "400 Bad Request", "codes.InvalidArgument", "Нет"],
      ["40001 (serialization_failure)", "Конфликт Serializable транзакции", "409 / 503", "codes.Aborted", "ДА (backoff!)"],
      ["40P01 (deadlock_detected)", "Взаимная блокировка строк", "409 / 503", "codes.Aborted", "ДА (backoff!)"],
      ["53300 (too_many_connections)", "Исчерпан max_connections БД", "503 Unavailable", "codes.Unavailable", "Срочно PgBouncer!"],
      ["context.DeadlineExceeded", "Таймаут запроса/транзакции", "504 Timeout", "codes.DeadlineExceeded", "Осторожно (идемпотентность)"],
    ],
  },
  {
    id: "core-go-gotchas",
    title: "Шпаргалка по граблям map, for и if/else",
    badge: "Core Go",
    description: "Быстрый чек-лист перед отправкой PR на ревью",
    headers: ["Ловушка", "Что пойдёт не так", "Идиоматичное решение"],
    rows: [
      ["var m map[K]V; m[k] = v", "panic: assignment to entry in nil map", "m := make(map[K]V, expectedCap)"],
      ["delete(m, k) в большом кэше", "Память бакетов НЕ возвращается ОС", "Периодически пересоздавать map (CompactMap)"],
      ["Параллельная запись в map", "fatal error (не ловится recover()!)", "sync.RWMutex или шардированная map + go test -race"],
      ["for _, v := range items { v.X = 1 }", "Мутируется копия, слайс не меняется!", "for i := range items { items[i].X = 1 }"],
      ["break внутри select в for", "Выходит только из select, цикл живёт!", "Поставить метку loop: for { ... break loop }"],
      ["err == ErrNotFound", "Сломается при fmt.Errorf(\"...: %w\", err)", "errors.Is(err, ErrNotFound) / errors.As(err, &t)"],
    ],
  },
  {
    id: "prod-server-checklist",
    title: "Чек-лист Production HTTP & gRPC Сервера",
    badge: "Production",
    description: "Обязательные настройки перед выходом в прод",
    headers: ["Область", "Обязательная настройка", "Зачем"],
    rows: [
      ["HTTP Timeouts", "ReadHeaderTimeout: 5s, Read: 10s, Write: 15s, Idle: 60s", "Защита от Slowloris и зависших сокетов"],
      ["HTTP Body", "http.MaxBytesReader + dec.DisallowUnknownFields()", "Защита от OOM и ошибок JSON-контракта"],
      ["HTTP Shutdown", "signal.NotifyContext + srv.Shutdown(Background+10s)", "Ноль оборванных запросов при деплое"],
      ["gRPC Server", "MaxRecvMsgSize + ChainUnaryInterceptor(Recover, Log, Auth)", "Ограничение памяти + изоляция паник"],
      ["gRPC Ops", "grpc_health_v1 + reflection.Register + GracefulStop()", "Пробы Kubernetes + отладка через grpcurl"],
      ["Protobuf", "UNSPECIFIED = 0, int64 для денег, reserved для удалённых тегов", "100% обратная совместимость клиентов"],
    ],
  },
  {
    id: "sql-for-go-cheatsheet",
    title: "SQL для Go-бэкендера: Главные правила производительности",
    badge: "SQL",
    description: "Концентрат паттернов, которые избавляют от N+1, гонок и Seq Scan",
    headers: ["Задача", "Плохой подход", "Продакшн SQL"],
    rows: [
      ["LEFT JOIN с фильтром", "WHERE o.status = 'paid' (убивает LEFT JOIN!)", "LEFT JOIN orders o ON o.user_id = u.id AND o.status = 'paid'"],
      ["Исключение записей", "WHERE id NOT IN (SELECT ...) (баг с NULL!)", "WHERE NOT EXISTS (SELECT 1 FROM ... WHERE ...)"],
      ["Последняя запись на сущность", "N+1 запросов из Go или GROUP BY + JOIN", "WITH r AS (SELECT *, ROW_NUMBER() OVER (PARTITION BY ... ORDER BY ts DESC))"],
      ["Пагинация глубоких страниц", "LIMIT 20 OFFSET 200000 (O(N))", "WHERE (created_at, id) < ($1, $2) ORDER BY created_at DESC, id DESC LIMIT 20"],
      ["Списание со склада / Upsert", "SELECT → if в Go → UPDATE (race condition!)", "UPDATE ... WHERE stock >= $1 RETURNING / INSERT ... ON CONFLICT DO UPDATE"],
      ["Составной B-Tree индекс", "Колонка диапазона (created_at) первой", "Сначала Equality (=), затем Range/ORDER BY: (user_id, status, created_at DESC)"],
    ],
  },
  {
    id: "next-go-grpc-zod-cheatsheet",
    title: "Next.js 16 + Zod + Go gRPC/Proto: Памятка интеграции",
    badge: "Next + Go",
    description: "Архитектурные правила связки Next.js BFF с Go-микросервисами",
    headers: ["Область", "Как НЕ надо", "Production Way (Next.js + Go)"],
    rows: [
      ["gRPC из браузера", "Пытаться открыть raw gRPC напрямую из client-side fetch", "Next.js Server (RSC / Route Handler) → Go gRPC, либо Connect-RPC"],
      ["Секреты и токены", "Класть JWT в localStorage и Go URL в NEXT_PUBLIC_*", "httpOnly cookie → Next.js BFF → Authorization: Bearer к внутреннему Go"],
      ["Валидация входа/выхода", "Доверять req.json() и типам TS в рантайме", "Zod safeParse + z.discriminatedUnion (зеркало Proto oneof) + z.coerce"],
      ["Proto int64 в JSON", "Response.json({ balance: 9007199254740993n }) → TypeError!", "Явно конвертировать bigint → string перед JSON-сериализацией"],
      ["Несколько Go-сервисов", "Последовательный await user; await wallet; await recs", "Promise.allSettled + graceful degradation для некритичных сервисов"],
      ["Кодогенерация Monorepo", "Писать TS-интерфейсы руками отдельно от .proto", "Единый buf.gen.yaml: protoc-gen-go + protoc-gen-go-grpc + protoc-gen-es"],
    ],
  },
];
