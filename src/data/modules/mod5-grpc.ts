import type { CourseModule, CourseTask } from "@/types/course";

export const mod5Grpc: CourseModule = {
  slug: "grpc-services",
  order: 5,
  title: "gRPC-сервер на Go: Стриминг, Интерсепторы, Ошибки и PostgreSQL",
  shortTitle: "gRPC Сервер",
  subtitle: "Поднятие Production gRPC-сервера, Reflection, Health, Interceptors, Metadata, Streaming и связка с pgx",
  description:
    "Финальный боевой модуль: поднимаем gRPC-сервер с ChainUnaryInterceptor, Health Check и Reflection, учимся правильно маппить ошибки PostgreSQL (`pgx.ErrNoRows`, `23505`, `context.DeadlineExceeded`) в gRPC `status.Error`, пишем интерсепторы аутентификации и recovery, реализуем Server Streaming с отменой контекста и соединяем всё в полноценный gRPC + PostgreSQL микросервис.",
  accent: "violet",
  icon: "zap",
  estimatedHours: "5–6 часов",
  skills: [
    "grpc.NewServer & net.Listen",
    "reflection & grpc_health_v1",
    "status.Error & codes.*",
    "ChainUnaryInterceptor & metadata",
    "Server Streaming & ctx.Done()",
    "gRPC + pgxpool GracefulStop",
  ],
  theory: [
    {
      id: "grpc-server-bootstrap",
      title: "Как поднять Production gRPC-сервер: Listener, Reflection, Health и GracefulStop",
      badge: "Bootstrap",
      levelTag: "Production gRPC",
      summary:
        "Минимальный `grpc.NewServer()` работает в туториале, но в Kubernetes ему нужны: цепочка интерсепторов, лимит размера сообщения, gRPC Health Checking Protocol, Reflection для `grpcurl` и `GracefulStop`.",
      paragraphs: [
        "Сервер поднимается поверх TCP-слушателя `lis, err := net.Listen(\"tcp\", \":50051\")` и `srv := grpc.NewServer(opts...)`. Всегда передавай `grpc.ChainUnaryInterceptor(recovery, logging, auth)` и ограничение `grpc.MaxRecvMsgSize(4 * 1024 * 1024)` (защита от OOM на гигантском protobuf-сообщении).",
        "Включай **Server Reflection** (`reflection.Register(srv)`) в dev/staging (и внутренних сетях) — тогда можно тестировать методы прямо из терминала через `grpcurl -plaintext localhost:50051 list` без таскания `.proto`-файлов! А для Kubernetes liveness/readiness проб регистрируй стандартный `health.NewServer()` через `healthpb.RegisterHealthServer(srv, healthSrv)`.",
        "При завершении работы вызывай `srv.GracefulStop()` — он шлёт HTTP/2 `GOAWAY`, не принимает новые RPC, но честно ждёт завершения всех текущих вызовов. В проде ставят страховочный таймер (например 15s): если клиент держит бесконечный стрим и не отключается — через 15s вызывается жёсткий `srv.Stop()`!",
      ],
      codeExample: {
        filename: "grpc_server_main.go",
        language: "go",
        code: `package main

import (
	"context"
	"net"

	"google.golang.org/grpc"
	"google.golang.org/grpc/health"
	healthpb "google.golang.org/grpc/health/grpc_health_v1"
	"google.golang.org/grpc/reflection"
)

func BuildGRPCServer(interceptors ...grpc.UnaryServerInterceptor) *grpc.Server {
	srv := grpc.NewServer(
		grpc.MaxRecvMsgSize(4<<20),
		grpc.ChainUnaryInterceptor(interceptors...),
	)

	// Health check для Kubernetes
	healthSrv := health.NewServer()
	healthSrv.SetServingStatus("", healthpb.HealthCheckResponse_SERVING)
	healthpb.RegisterHealthServer(srv, healthSrv)

	// Reflection для grpcurl / Postman
	reflection.Register(srv)
	return srv
}

func ServeUntilCancel(ctx context.Context, srv *grpc.Server, lis net.Listener) error {
	go func() {
		<-ctx.Done()
		srv.GracefulStop()
	}()
	return srv.Serve(lis)
}`,
        caption: "Production bootstrap gRPC-сервера с лимитом сообщений, интерсепторами, Health, Reflection и GracefulStop",
      },
    },
    {
      id: "grpc-errors-interceptors",
      title: "Status Codes, Metadata, Interceptors и Связка с PostgreSQL",
      badge: "Interceptors",
      levelTag: "Senior Go",
      summary:
        "В gRPC никогда не возвращают сырой `errors.New(...)` — клиент получит невнятный `codes.Unknown`! Все ошибки обязаны конвертироваться через `status.Error(codes.*, msg)`.",
      paragraphs: [
        "**Золотая таблица маппинга PostgreSQL → gRPC**: `pgx.ErrNoRows` / `sql.ErrNoRows` → `codes.NotFound`; `pgconn.PgError{Code: \"23505\"}` (unique_violation) → `codes.AlreadyExists`; `23503` (foreign_key) или ошибка валидации → `codes.InvalidArgument`; `context.DeadlineExceeded` → `codes.DeadlineExceeded`; `context.Canceled` → `codes.Canceled`; любая другая ошибка БД → `codes.Internal` с безопасным текстом (подробности пишем только в логи!).",
        "**Metadata** — это аналог HTTP-заголовков поверх HTTP/2 (`metadata.MD` = `map[string][]string`, ключи ВСЕГДА в нижнем регистре!). На сервере читаем входящие заголовки через `md, ok := metadata.FromIncomingContext(ctx)` → `vals := md.Get(\"authorization\")`.",
        "**UnaryServerInterceptor** имеет сигнатуру `func(ctx context.Context, req any, info *grpc.UnaryServerInfo, handler grpc.UnaryHandler) (any, error)`. Он идеально подходит для: 1) перехвата паник (`defer recover()` → `err = status.Error(codes.Internal, ...)` с именованным возвратом `(resp any, err error)`); 2) проверки токена из `metadata`; 3) логирования `info.FullMethod`, статуса и latency.",
        "**Server Streaming**: в цикле отправки событий на клиент всегда делай `select { case <-stream.Context().Done(): return status.FromContextError(...) case ev, ok := <-events: ... }` — иначе при отключении клиента горутина на сервере утечёт навсегда!",
      ],
      comparisonTable: {
        headers: ["Ошибка / Ситуация", "gRPC Code", "HTTP Аналог"],
        rows: [
          ["Пустое поле, неверный формат, FK 23503", "`codes.InvalidArgument`", "400 Bad Request"],
          ["Нет токена / неверный JWT", "`codes.Unauthenticated`", "401 Unauthorized"],
          ["Токен валиден, но нет прав (RBAC)", "`codes.PermissionDenied`", "403 Forbidden"],
          ["`pgx.ErrNoRows` / `sql.ErrNoRows`", "`codes.NotFound`", "404 Not Found"],
          ["`pgconn.PgError` `23505` (unique)", "`codes.AlreadyExists`", "409 Conflict"],
          ["Недостаточно средств на балансе", "`codes.FailedPrecondition`", "412 / 422"],
          ["Превышен Rate Limit", "`codes.ResourceExhausted`", "429 Too Many Requests"],
          ["`context.DeadlineExceeded`", "`codes.DeadlineExceeded`", "504 Gateway Timeout"],
          ["Паника / падение Postgres", "`codes.Internal`", "500 Internal Error"],
        ],
      },
    },
  ],
};

export const mod5Tasks: CourseTask[] = [
  {
    id: "m5-grpc-bootstrap-server",
    moduleSlug: "grpc-services",
    order: 1,
    title: "Поднимаем Production gRPC-сервер",
    subtitle: "grpc.NewServer, MaxRecvMsgSize, ChainUnaryInterceptor, Health, Reflection и GracefulStop",
    difficulty: "middle",
    xp: 180,
    estimatedMinutes: 16,
    levelBadge: "gRPC Server",
    tags: ["grpc", "reflection", "health", "GracefulStop"],
    kind: "go-test",
    scenario:
      "Собери production-ready конструктор `NewProductionGRPCServer` и раннер `RunGRPCServer`: сервер должен ограничивать входящие сообщения до 4 MiB, подключать переданные интерсепторы через `grpc.ChainUnaryInterceptor`, регистрировать стандартный `grpc.health.v1.Health` со статусом `SERVING`, включать `reflection.Register(srv)` и корректно вызывать `srv.GracefulStop()` при отмене `ctx`!",
    requirements: [
      "`NewProductionGRPCServer(interceptors ...grpc.UnaryServerInterceptor) *grpc.Server`: создаёт сервер с `grpc.MaxRecvMsgSize(4 << 20)` и `grpc.ChainUnaryInterceptor(interceptors...)`.",
      "Создаёт `healthSrv := health.NewServer()`, выставляет `healthSrv.SetServingStatus(\"\", healthpb.HealthCheckResponse_SERVING)` и регистрирует через `healthpb.RegisterHealthServer(srv, healthSrv)`.",
      "Включает рефлексию: `reflection.Register(srv)`.",
      "`RunGRPCServer(ctx context.Context, srv *grpc.Server, lis net.Listener) error`: запускает горутину, которая ждёт `<-ctx.Done()` и вызывает `srv.GracefulStop()`, а в основном потоке возвращает `srv.Serve(lis)`.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package grpcboot

import (
	"context"
	"errors"
	"net"

	"google.golang.org/grpc"
	"google.golang.org/grpc/health"
	healthpb "google.golang.org/grpc/health/grpc_health_v1"
	"google.golang.org/grpc/reflection"
)

func NewProductionGRPCServer(interceptors ...grpc.UnaryServerInterceptor) *grpc.Server {
	_ = health.NewServer
	_ = healthpb.HealthCheckResponse_SERVING
	_ = reflection.Register
	// TODO: создай grpc.Server с MaxRecvMsgSize(4<<20), ChainUnaryInterceptor, Health и Reflection
	return nil
}

func RunGRPCServer(ctx context.Context, srv *grpc.Server, lis net.Listener) error {
	// TODO: при отмене ctx вызови srv.GracefulStop(), верни srv.Serve(lis)
	return errors.New("not implemented")
}
`,
    goTestCode: `package grpcboot

import (
	"context"
	"net"
	"testing"
	"time"

	"google.golang.org/grpc"
)

func TestNewProductionGRPCServer_Config(t *testing.T) {
	noop := func(ctx context.Context, req any, info *grpc.UnaryServerInfo, handler grpc.UnaryHandler) (any, error) {
		return handler(ctx, req)
	}
	srv := NewProductionGRPCServer(noop, noop)
	if srv == nil {
		t.Fatal("server is nil")
	}
	if srv.MaxRecvMsgSizeVal() != 4<<20 {
		t.Fatalf("MaxRecvMsgSize = %d, want %d (4 MiB)", srv.MaxRecvMsgSizeVal(), 4<<20)
	}
	if len(srv.Interceptors()) != 2 {
		t.Fatalf("interceptors count = %d, want 2", len(srv.Interceptors()))
	}
	if !srv.HasReflection() {
		t.Fatal("reflection was not registered! Call reflection.Register(srv)")
	}
	if _, ok := srv.Services()["grpc.health.v1.Health"]; !ok {
		t.Fatal("grpc health service was not registered!")
	}
}

func TestRunGRPCServer_GracefulStop(t *testing.T) {
	srv := NewProductionGRPCServer()
	lis, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}

	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() {
		done <- RunGRPCServer(ctx, srv, lis)
	}()

	time.Sleep(25 * time.Millisecond)
	cancel()

	select {
	case err := <-done:
		if err != nil {
			t.Fatalf("RunGRPCServer returned error: %v", err)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("RunGRPCServer did not stop after ctx cancel")
	}

	if !srv.WasServed() || !srv.WasGracefullyStopped() {
		t.Fatalf("expected Serve=true GracefulStop=true, got %v %v", srv.WasServed(), srv.WasGracefullyStopped())
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Опции grpc.NewServer",
        content:
          "Передай `grpc.MaxRecvMsgSize(4 << 20)` и `grpc.ChainUnaryInterceptor(interceptors...)` в `grpc.NewServer(...)`.",
      },
      {
        level: 2,
        title: "Регистрация Health и Reflection",
        content:
          "`hs := health.NewServer(); hs.SetServingStatus(\"\", healthpb.HealthCheckResponse_SERVING); healthpb.RegisterHealthServer(srv, hs); reflection.Register(srv)`.",
      },
      {
        level: 3,
        title: "RunGRPCServer",
        content:
          "Запусти горутину `go func() { <-ctx.Done(); srv.GracefulStop() }()` и верни `srv.Serve(lis)`.",
      },
    ],
    solutionCode: `package grpcboot

import (
	"context"
	"net"

	"google.golang.org/grpc"
	"google.golang.org/grpc/health"
	healthpb "google.golang.org/grpc/health/grpc_health_v1"
	"google.golang.org/grpc/reflection"
)

func NewProductionGRPCServer(interceptors ...grpc.UnaryServerInterceptor) *grpc.Server {
	srv := grpc.NewServer(
		grpc.MaxRecvMsgSize(4<<20),
		grpc.ChainUnaryInterceptor(interceptors...),
	)

	healthSrv := health.NewServer()
	healthSrv.SetServingStatus("", healthpb.HealthCheckResponse_SERVING)
	healthpb.RegisterHealthServer(srv, healthSrv)

	reflection.Register(srv)
	return srv
}

func RunGRPCServer(ctx context.Context, srv *grpc.Server, lis net.Listener) error {
	go func() {
		<-ctx.Done()
		srv.GracefulStop()
	}()
	return srv.Serve(lis)
}
`,
    solutionExplanation:
      "Чистый bootstrap gRPC-сервера, который сразу готов к деплою в Kubernetes (health probes + graceful stop + reflection + лимит размера пакета).",
  },
  {
    id: "m5-grpc-pg-error-mapper",
    moduleSlug: "grpc-services",
    order: 2,
    title: "Маппер ошибок: PostgreSQL → gRPC Status Codes",
    subtitle: "pgx.ErrNoRows, pgconn.PgError (23505/23503), context и защита от утечки SQL",
    difficulty: "middle-plus",
    xp: 190,
    estimatedMinutes: 16,
    levelBadge: "gRPC + Postgres",
    tags: ["grpc", "status", "codes", "pgconn.PgError", "pgx"],
    kind: "go-test",
    scenario:
      "Реализуй функцию `MapDBErrorToGRPC(err error) error` и gRPC-хендлер `OrderServer.CreateOrder`, которые переводят ошибки PostgreSQL (`pgx.ErrNoRows`, `pgconn.PgError` коды `23505`/`23503`, `context.DeadlineExceeded`, `context.Canceled`) в строгие `status.Error(codes.*, ...)` — и НИКОГДА не отправляют клиенту сырой SQL или пароль БД!",
    requirements: [
      "`MapDBErrorToGRPC(err)`: `nil` → `nil`.",
      "`errors.Is(err, pgx.ErrNoRows)` → `status.Error(codes.NotFound, \"entity not found\")`.",
      "`errors.Is(err, context.DeadlineExceeded)` → `status.Error(codes.DeadlineExceeded, \"request timeout\")`.",
      "`errors.Is(err, context.Canceled)` → `status.Error(codes.Canceled, \"request canceled\")`.",
      "`*pgconn.PgError`: `Code == \"23505\"` → `codes.AlreadyExists`; `Code == \"23503\"` → `codes.InvalidArgument`; `Code == \"40001\"` или `\"40P01\"` → `codes.Aborted`.",
      "Любая неизвестная ошибка → `status.Error(codes.Internal, \"internal database error\")` (без текста оригинальной ошибки!).",
      "`CreateOrder(ctx, req)`: валидирует `req.OrderID != \"\"` и `req.Amount > 0` (иначе `status.Error(codes.InvalidArgument, ...)`), вызывает `s.repo.Insert(ctx, req)` и при ошибке возвращает `MapDBErrorToGRPC(err)`.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package grpcerr

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type CreateOrderReq struct {
	OrderID string
	Amount  int64
}

type OrderRepo interface {
	Insert(ctx context.Context, req CreateOrderReq) error
}

type OrderServer struct {
	repo OrderRepo
}

func NewOrderServer(repo OrderRepo) *OrderServer {
	return &OrderServer{repo: repo}
}

func MapDBErrorToGRPC(err error) error {
	_ = pgx.ErrNoRows
	var pgErr *pgconn.PgError
	_ = pgErr
	// TODO: смаппь ошибки Postgres и context в gRPC status.Error
	return status.Error(codes.Unknown, "not implemented")
}

func (s *OrderServer) CreateOrder(ctx context.Context, req CreateOrderReq) error {
	// TODO: валидация + вызов repo.Insert + MapDBErrorToGRPC
	return errors.New("not implemented")
}
`,
    goTestCode: `package grpcerr

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

func TestMapDBErrorToGRPC(t *testing.T) {
	cases := []struct {
		name     string
		err      error
		wantCode codes.Code
	}{
		{"nil", nil, codes.OK},
		{"no rows wrapped", fmt.Errorf("select: %w", pgx.ErrNoRows), codes.NotFound},
		{"unique 23505", fmt.Errorf("insert: %w", &pgconn.PgError{Code: "23505", ConstraintName: "orders_pkey"}), codes.AlreadyExists},
		{"fk 23503", &pgconn.PgError{Code: "23503"}, codes.InvalidArgument},
		{"serialization 40001", &pgconn.PgError{Code: "40001"}, codes.Aborted},
		{"deadlock 40P01", &pgconn.PgError{Code: "40P01"}, codes.Aborted},
		{"deadline", fmt.Errorf("pg: %w", context.DeadlineExceeded), codes.DeadlineExceeded},
		{"canceled", context.Canceled, codes.Canceled},
		{"unknown", errors.New("FATAL: password auth failed for user root"), codes.Internal},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := MapDBErrorToGRPC(tc.err)
			if status.Code(got) != tc.wantCode {
				t.Fatalf("MapDBErrorToGRPC(%v) code = %s, want %s", tc.err, status.Code(got), tc.wantCode)
			}
			if tc.wantCode == codes.Internal && strings.Contains(got.Error(), "password auth") {
				t.Fatal("утечка сырой ошибки БД в gRPC статус!")
			}
		})
	}
}

type fakeRepo struct{ err error }

func (f *fakeRepo) Insert(ctx context.Context, req CreateOrderReq) error { return f.err }

func TestOrderServer_CreateOrder(t *testing.T) {
	s := NewOrderServer(&fakeRepo{err: &pgconn.PgError{Code: "23505"}})

	if err := s.CreateOrder(context.Background(), CreateOrderReq{OrderID: "", Amount: 100}); status.Code(err) != codes.InvalidArgument {
		t.Fatalf("empty OrderID code = %s, want InvalidArgument", status.Code(err))
	}
	if err := s.CreateOrder(context.Background(), CreateOrderReq{OrderID: "ord-1", Amount: 0}); status.Code(err) != codes.InvalidArgument {
		t.Fatalf("zero amount code = %s, want InvalidArgument", status.Code(err))
	}
	if err := s.CreateOrder(context.Background(), CreateOrderReq{OrderID: "ord-1", Amount: 500}); status.Code(err) != codes.AlreadyExists {
		t.Fatalf("duplicate order code = %s, want AlreadyExists", status.Code(err))
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Проверяй errors.As для *pgconn.PgError",
        content:
          "Объяви `var pgErr *pgconn.PgError`. Если `errors.As(err, &pgErr)`, сделай `switch pgErr.Code` для `\"23505\"`, `\"23503\"`, `\"40001\"`, `\"40P01\"`.",
      },
      {
        level: 2,
        title: "Не забудь про nil и context ошибки",
        content:
          "В начале проверь `if err == nil { return nil }`, затем `errors.Is(err, pgx.ErrNoRows)`, `context.DeadlineExceeded`, `context.Canceled`.",
      },
      {
        level: 3,
        title: "Безопасный default",
        content:
          "В самом конце верни `status.Error(codes.Internal, \"internal database error\")` — без `err.Error()`!",
      },
    ],
    solutionCode: `package grpcerr

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type CreateOrderReq struct {
	OrderID string
	Amount  int64
}

type OrderRepo interface {
	Insert(ctx context.Context, req CreateOrderReq) error
}

type OrderServer struct {
	repo OrderRepo
}

func NewOrderServer(repo OrderRepo) *OrderServer {
	return &OrderServer{repo: repo}
}

func MapDBErrorToGRPC(err error) error {
	if err == nil {
		return nil
	}

	var pgErr *pgconn.PgError
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		return status.Error(codes.NotFound, "entity not found")
	case errors.Is(err, context.DeadlineExceeded):
		return status.Error(codes.DeadlineExceeded, "request timeout")
	case errors.Is(err, context.Canceled):
		return status.Error(codes.Canceled, "request canceled")
	case errors.As(err, &pgErr):
		switch pgErr.Code {
		case "23505":
			return status.Error(codes.AlreadyExists, "resource already exists")
		case "23503":
			return status.Error(codes.InvalidArgument, "invalid reference")
		case "40001", "40P01":
			return status.Error(codes.Aborted, "concurrent transaction conflict, please retry")
		}
	}
	return status.Error(codes.Internal, "internal database error")
}

func (s *OrderServer) CreateOrder(ctx context.Context, req CreateOrderReq) error {
	if req.OrderID == "" || req.Amount <= 0 {
		return status.Error(codes.InvalidArgument, "order_id and positive amount are required")
	}
	if err := s.repo.Insert(ctx, req); err != nil {
		return MapDBErrorToGRPC(err)
	}
	return nil
}
`,
    solutionExplanation:
      "Централизованный `MapDBErrorToGRPC` гарантирует единую семантику gRPC кодов по всему микросервису и защищает от утечки внутренних деталей Postgres.",
  },
  {
    id: "m5-grpc-unary-interceptors",
    moduleSlug: "grpc-services",
    order: 3,
    title: "gRPC Unary Interceptors: Metadata Auth + Panic Recovery",
    subtitle: "Чтение входящих metadata, проброс user_id в контекст и именованный return для recover()",
    difficulty: "senior",
    xp: 210,
    estimatedMinutes: 20,
    levelBadge: "Interceptors",
    tags: ["grpc", "interceptors", "metadata", "recover", "auth"],
    kind: "go-test",
    scenario:
      "Напиши два боевого уровня `grpc.UnaryServerInterceptor`: 1) `RecoveryInterceptor` — ловит панику внутри любого RPC-хендлера и возвращает `status.Error(codes.Internal, \"internal server error\")` (обрати внимание: чтобы изменить `err` из `defer`, нужен именованный return `(resp any, err error)`!); 2) `AuthInterceptor(publicMethods, verifyToken)` — пропускает публичные методы (из `map[string]struct{}`), а для остальных достаёт `authorization` из `metadata.FromIncomingContext(ctx)`, проверяет `Bearer <token>` и кладёт `userID` в контекст!",
    requirements: [
      "`RecoveryInterceptor()`: возвращает `grpc.UnaryServerInterceptor`. При панике внутри `handler(ctx, req)` НЕ роняет процесс, а возвращает `(nil, status.Error(codes.Internal, \"internal server error\"))`.",
      "`UserIDFromContext(ctx context.Context) (string, bool)` извлекает `userID` по приватному ключу.",
      "`AuthInterceptor(publicMethods map[string]struct{}, verify func(token string) (string, error)) grpc.UnaryServerInterceptor`:",
      "— Если `info.FullMethod` есть в `publicMethods` — сразу вызывает `handler(ctx, req)` без проверки токена.",
      "— Иначе достаёт `md, ok := metadata.FromIncomingContext(ctx)`, берёт `vals := md.Get(\"authorization\")`. Если `!ok || len(vals) == 0` или нет префикса `\"Bearer \"` → `status.Error(codes.Unauthenticated, \"missing token\")`.",
      "— Вызывает `verify(token)`: при ошибке → `codes.Unauthenticated`; при успехе кладёт `userID` в `ctx` и вызывает `handler(ctx, req)`.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package grpcint

import (
	"context"
	"strings"

	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
)

type userIDKey struct{}

func UserIDFromContext(ctx context.Context) (string, bool) {
	// TODO: достань userID из ctx
	return "", false
}

func RecoveryInterceptor() grpc.UnaryServerInterceptor {
	return func(ctx context.Context, req any, info *grpc.UnaryServerInfo, handler grpc.UnaryHandler) (resp any, err error) {
		// TODO: defer recover() -> err = status.Error(codes.Internal, "internal server error")
		return handler(ctx, req)
	}
}

func AuthInterceptor(
	publicMethods map[string]struct{},
	verify func(token string) (string, error),
) grpc.UnaryServerInterceptor {
	_ = strings.CutPrefix
	_ = metadata.FromIncomingContext
	return func(ctx context.Context, req any, info *grpc.UnaryServerInfo, handler grpc.UnaryHandler) (any, error) {
		// TODO: проверь publicMethods, затем metadata authorization Bearer token
		return nil, status.Error(codes.Unimplemented, "not implemented")
	}
}
`,
    goTestCode: `package grpcint

import (
	"context"
	"errors"
	"testing"

	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
)

func TestRecoveryInterceptor(t *testing.T) {
	inc := RecoveryInterceptor()
	resp, err := inc(context.Background(), "req", &grpc.UnaryServerInfo{FullMethod: "/svc/Boom"}, func(ctx context.Context, req any) (any, error) {
		panic("slice bounds out of range")
	})
	if resp != nil || status.Code(err) != codes.Internal {
		t.Fatalf("got resp=%v err=%v, want nil & codes.Internal", resp, err)
	}
}

func TestAuthInterceptor(t *testing.T) {
	public := map[string]struct{}{
		"/grpc.health.v1.Health/Check": {},
	}
	verify := func(tok string) (string, error) {
		if tok == "valid-tok" {
			return "user-42", nil
		}
		return "", errors.New("expired")
	}
	inc := AuthInterceptor(public, verify)

	// 1. Public method bypasses auth
	res, err := inc(context.Background(), nil, &grpc.UnaryServerInfo{FullMethod: "/grpc.health.v1.Health/Check"}, func(ctx context.Context, req any) (any, error) {
		return "SERVING", nil
	})
	if err != nil || res != "SERVING" {
		t.Fatalf("public method failed: res=%v err=%v", res, err)
	}

	// 2. Missing metadata -> Unauthenticated
	_, err = inc(context.Background(), nil, &grpc.UnaryServerInfo{FullMethod: "/pay.v1.Pay/Charge"}, func(ctx context.Context, req any) (any, error) {
		return "ok", nil
	})
	if status.Code(err) != codes.Unauthenticated {
		t.Fatalf("missing md code = %s, want Unauthenticated", status.Code(err))
	}

	// 3. Valid Bearer token -> injects userID into ctx
	mdCtx := metadata.NewIncomingContext(context.Background(), metadata.Pairs("authorization", "Bearer valid-tok"))
	var gotUser string
	_, err = inc(mdCtx, nil, &grpc.UnaryServerInfo{FullMethod: "/pay.v1.Pay/Charge"}, func(ctx context.Context, req any) (any, error) {
		uid, ok := UserIDFromContext(ctx)
		if !ok {
			t.Error("userID missing from context")
		}
		gotUser = uid
		return "charged", nil
	})
	if err != nil || gotUser != "user-42" {
		t.Fatalf("auth success failed: err=%v gotUser=%q", err, gotUser)
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Именованный return в RecoveryInterceptor",
        content:
          "Поскольку сигнатура уже использует `(resp any, err error)`, внутри `defer func()` просто присвой `if r := recover(); r != nil { resp = nil; err = status.Error(codes.Internal, \"internal server error\") }`!",
      },
      {
        level: 2,
        title: "Проверка publicMethods через comma-ok",
        content:
          "`if _, isPublic := publicMethods[info.FullMethod]; isPublic { return handler(ctx, req) }` — работает за O(1)!",
      },
      {
        level: 3,
        title: "Чтение metadata",
        content:
          "`md, ok := metadata.FromIncomingContext(ctx)` → `vals := md.Get(\"authorization\")` → `token, ok := strings.CutPrefix(vals[0], \"Bearer \")`.",
      },
    ],
    solutionCode: `package grpcint

import (
	"context"
	"strings"

	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
)

type userIDKey struct{}

func UserIDFromContext(ctx context.Context) (string, bool) {
	uid, ok := ctx.Value(userIDKey{}).(string)
	return uid, ok
}

func RecoveryInterceptor() grpc.UnaryServerInterceptor {
	return func(ctx context.Context, req any, info *grpc.UnaryServerInfo, handler grpc.UnaryHandler) (resp any, err error) {
		defer func() {
			if r := recover(); r != nil {
				resp = nil
				err = status.Error(codes.Internal, "internal server error")
			}
		}()
		return handler(ctx, req)
	}
}

func AuthInterceptor(
	publicMethods map[string]struct{},
	verify func(token string) (string, error),
) grpc.UnaryServerInterceptor {
	return func(ctx context.Context, req any, info *grpc.UnaryServerInfo, handler grpc.UnaryHandler) (any, error) {
		if _, isPublic := publicMethods[info.FullMethod]; isPublic {
			return handler(ctx, req)
		}

		md, ok := metadata.FromIncomingContext(ctx)
		if !ok {
			return nil, status.Error(codes.Unauthenticated, "missing metadata")
		}
		vals := md.Get("authorization")
		if len(vals) == 0 {
			return nil, status.Error(codes.Unauthenticated, "missing authorization token")
		}
		token, hasPrefix := strings.CutPrefix(vals[0], "Bearer ")
		token = strings.TrimSpace(token)
		if !hasPrefix || token == "" {
			return nil, status.Error(codes.Unauthenticated, "invalid authorization format")
		}

		userID, err := verify(token)
		if err != nil {
			return nil, status.Error(codes.Unauthenticated, "invalid token")
		}

		ctx = context.WithValue(ctx, userIDKey{}, userID)
		return handler(ctx, req)
	}
}
`,
    solutionExplanation:
      "Два базовых интерсептора любого боевого gRPC-сервиса: recovery защищает процесс от падений, а auth с `publicMethods` не ломает health checks и reflection.",
  },
  {
    id: "m5-grpc-server-streaming",
    moduleSlug: "grpc-services",
    order: 4,
    title: "gRPC Server Streaming: Поток котировок без утечки горутин",
    subtitle: "select на stream.Context().Done(), фильтрация символов и корректное завершение стрима",
    difficulty: "senior",
    xp: 220,
    estimatedMinutes: 20,
    levelBadge: "Server Stream",
    tags: ["grpc", "streaming", "channels", "context", "race"],
    kind: "go-test",
    enableRaceFlag: true,
    scenario:
      "Криптобиржа отдаёт поток ценовых тиков через Server Streaming RPC `WatchQuotes(req, stream)`. Клиент подписывается на набор тикеров (`req.Symbols`, например `[\"BTC\", \"ETH\"]`). Внутри `WatchQuotes` нужно фильтровать входящий канал `quotes <-chan Quote` за O(1) через `map[string]struct{}`, отправлять подходящие тики через `stream.Send(q)`, немедленно выходить при отмене `stream.Context().Done()` (возвращая `status.Error(codes.Canceled, ...)`) и корректно завершаться с `nil`, когда канал `quotes` закрыт!",
    requirements: [
      "Если `len(req.Symbols) == 0` — сразу верни `status.Error(codes.InvalidArgument, \"symbols required\")`.",
      "Сложи `req.Symbols` в `allowed := make(map[string]struct{}, len(req.Symbols))` для проверки за O(1).",
      "В бесконечном цикле используй `select` между `<-stream.Context().Done()` и `q, ok := <-s.quotes`.",
      "При `<-stream.Context().Done()` верни `status.Error(codes.Canceled, \"client disconnected\")` (если `DeadlineExceeded` — `codes.DeadlineExceeded`).",
      "При закрытии канала (`!ok`) верни `nil`. Если тикер не в `allowed` — пропусти. При ошибке `stream.Send(q)` — сразу верни эту ошибку!",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package grpcstream

import (
	"context"
	"errors"

	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type Quote struct {
	Symbol string
	Price  int64
}

type WatchRequest struct {
	Symbols []string
}

type QuoteStream interface {
	Context() context.Context
	Send(Quote) error
}

type MarketServer struct {
	quotes <-chan Quote
}

func NewMarketServer(quotes <-chan Quote) *MarketServer {
	return &MarketServer{quotes: quotes}
}

func (s *MarketServer) WatchQuotes(req WatchRequest, stream QuoteStream) error {
	_ = errors.Is
	// TODO: валидация, map для O(1) фильтрации, select на stream.Context().Done() и s.quotes
	return status.Error(codes.Unimplemented, "not implemented")
}
`,
    goTestCode: `package grpcstream

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type fakeStream struct {
	ctx     context.Context
	mu      sync.Mutex
	sent    []Quote
	sendErr error
}

func (f *fakeStream) Context() context.Context { return f.ctx }
func (f *fakeStream) Send(q Quote) error {
	if f.sendErr != nil {
		return f.sendErr
	}
	f.mu.Lock()
	f.sent = append(f.sent, q)
	f.mu.Unlock()
	return nil
}

func TestWatchQuotes_FilterAndClose(t *testing.T) {
	ch := make(chan Quote, 4)
	ch <- Quote{Symbol: "BTC", Price: 100000}
	ch <- Quote{Symbol: "DOGE", Price: 1}
	ch <- Quote{Symbol: "ETH", Price: 3500}
	close(ch)

	srv := NewMarketServer(ch)
	st := &fakeStream{ctx: context.Background()}

	if err := srv.WatchQuotes(WatchRequest{Symbols: []string{"BTC", "ETH"}}, st); err != nil {
		t.Fatalf("WatchQuotes err = %v", err)
	}
	if len(st.sent) != 2 || st.sent[0].Symbol != "BTC" || st.sent[1].Symbol != "ETH" {
		t.Fatalf("unexpected sent quotes: %+v", st.sent)
	}

	// Empty symbols -> InvalidArgument
	if err := srv.WatchQuotes(WatchRequest{}, st); status.Code(err) != codes.InvalidArgument {
		t.Fatalf("empty symbols code = %s, want InvalidArgument", status.Code(err))
	}
}

func TestWatchQuotes_ClientCancelNoLeak(t *testing.T) {
	ch := make(chan Quote) // никогда не закрывается
	srv := NewMarketServer(ch)
	ctx, cancel := context.WithCancel(context.Background())
	st := &fakeStream{ctx: ctx}

	done := make(chan error, 1)
	go func() {
		done <- srv.WatchQuotes(WatchRequest{Symbols: []string{"BTC"}}, st)
	}()

	time.Sleep(15 * time.Millisecond)
	cancel()

	select {
	case err := <-done:
		if status.Code(err) != codes.Canceled {
			t.Fatalf("canceled stream code = %s, want Canceled", status.Code(err))
		}
	case <-time.After(time.Second):
		t.Fatal("утечка горутины: WatchQuotes не вышел после отмены stream.Context()!")
	}

	// Send error stops stream
	ch2 := make(chan Quote, 1)
	ch2 <- Quote{Symbol: "BTC", Price: 1}
	stErr := &fakeStream{ctx: context.Background(), sendErr: errors.New("broken pipe")}
	if err := NewMarketServer(ch2).WatchQuotes(WatchRequest{Symbols: []string{"BTC"}}, stErr); err == nil {
		t.Fatal("expected stream.Send error to propagate")
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Множество разрешённых символов",
        content:
          "Построй `allowed := make(map[string]struct{}, len(req.Symbols))` и добавь каждый символ.",
      },
      {
        level: 2,
        title: "select с отменой контекста",
        content:
          "Внутри `for` делай `select { case <-ctx.Done(): ... case q, ok := <-s.quotes: ... }`. Для `ctx.Err()` проверь `errors.Is(ctx.Err(), context.DeadlineExceeded)` → `codes.DeadlineExceeded`, иначе `codes.Canceled`.",
      },
      {
        level: 3,
        title: "Фильтрация и отправка",
        content:
          "Если `!ok { return nil }`. Если `_, match := allowed[q.Symbol]; !match { continue }`. Затем `if err := stream.Send(q); err != nil { return err }`.",
      },
    ],
    solutionCode: `package grpcstream

import (
	"context"
	"errors"

	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type Quote struct {
	Symbol string
	Price  int64
}

type WatchRequest struct {
	Symbols []string
}

type QuoteStream interface {
	Context() context.Context
	Send(Quote) error
}

type MarketServer struct {
	quotes <-chan Quote
}

func NewMarketServer(quotes <-chan Quote) *MarketServer {
	return &MarketServer{quotes: quotes}
}

func (s *MarketServer) WatchQuotes(req WatchRequest, stream QuoteStream) error {
	if len(req.Symbols) == 0 {
		return status.Error(codes.InvalidArgument, "at least one symbol is required")
	}

	allowed := make(map[string]struct{}, len(req.Symbols))
	for _, sym := range req.Symbols {
		allowed[sym] = struct{}{}
	}

	ctx := stream.Context()
	for {
		select {
		case <-ctx.Done():
			if errors.Is(ctx.Err(), context.DeadlineExceeded) {
				return status.Error(codes.DeadlineExceeded, "stream deadline exceeded")
			}
			return status.Error(codes.Canceled, "client disconnected")
		case q, ok := <-s.quotes:
			if !ok {
				return nil
			}
			if _, match := allowed[q.Symbol]; !match {
				continue
			}
			if err := stream.Send(q); err != nil {
				return err
			}
		}
	}
}
`,
    solutionExplanation:
      "Комбинация `map[string]struct{}` + `select` на `stream.Context().Done()` даёт O(1) фильтрацию, проходит `-race` и полностью исключает утечку серверных горутин при обрыве клиента.",
  },
  {
    id: "m5-grpc-postgres-capstone",
    moduleSlug: "grpc-services",
    order: 5,
    title: "Финальный босс: gRPC + PostgreSQL Tx + Idempotency",
    subtitle: "Собери полный микросервис кошелька: валидация → pgxpool транзакция → маппинг gRPC кодов",
    difficulty: "staff",
    xp: 300,
    estimatedMinutes: 28,
    levelBadge: "Capstone · Full Stack",
    tags: ["grpc", "pgxpool", "transactions", "idempotency", "capstone"],
    kind: "go-test",
    scenario:
      "Финальное испытание курса — соединяем **ВСЁ** в одном методе `WalletGRPCServer.Transfer(ctx, req)`: 1) валидация `IdempotencyKey`, `FromID`, `ToID`, `Amount`; 2) проверка `pgxpool` транзакции `BeginTx` + `defer tx.Rollback(ctx)`; 3) вставка ключа идемпотентности `INSERT INTO idempotency_keys (key) VALUES ($1)` (если Postgres вернул `23505` — возвращаем `codes.AlreadyExists`!); 4) блокировка счетов `FOR UPDATE` в порядке возрастания ID и проверка баланса (если не хватает — `codes.FailedPrecondition`, если нет счёта — `codes.NotFound`); 5) два `UPDATE` и `tx.Commit(ctx)`!",
    requirements: [
      "Валидация: если `IdempotencyKey == \"\"` или `Amount <= 0` или `FromID == ToID` → `status.Error(codes.InvalidArgument, ...)`.",
      "Открыть `tx, err := s.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})` + `defer tx.Rollback(ctx)`.",
      "Вставить ключ идемпотентности: `tx.Exec(ctx, \"INSERT INTO idempotency_keys (key) VALUES ($1)\", req.IdempotencyKey)`. Если вернулась `*pgconn.PgError` с кодом `\"23505\"` → `status.Error(codes.AlreadyExists, \"duplicate transfer\")`.",
      "Заблокировать оба счёта `SELECT balance FROM accounts WHERE id = $1 FOR UPDATE` в порядке `min(FromID, ToID)` → `max(FromID, ToID)`. При `pgx.ErrNoRows` → `codes.NotFound`. Если баланс отправителя `< req.Amount` → `codes.FailedPrecondition`.",
      "Выполнить списание и зачисление, сделать `tx.Commit(ctx)` и вернуть `TransferResp{NewFromBalance: fromBal - req.Amount, NewToBalance: toBal + req.Amount}, nil`.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package walletgrpc

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type TransferReq struct {
	IdempotencyKey string
	FromID         int64
	ToID           int64
	Amount         int64
}

type TransferResp struct {
	NewFromBalance int64
	NewToBalance   int64
}

type WalletGRPCServer struct {
	pool *pgxpool.Pool
}

func NewWalletGRPCServer(pool *pgxpool.Pool) *WalletGRPCServer {
	return &WalletGRPCServer{pool: pool}
}

func (s *WalletGRPCServer) Transfer(ctx context.Context, req TransferReq) (TransferResp, error) {
	_ = errors.As
	_ = pgx.ErrNoRows
	var pgErr *pgconn.PgError
	_ = pgErr
	// TODO: собери полноценный gRPC + PostgreSQL перевод с идемпотентностью и deadlock-free FOR UPDATE!
	return TransferResp{}, status.Error(codes.Unimplemented, "not implemented")
}
`,
    goTestCode: `package walletgrpc

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type capRow struct {
	v   int64
	err error
}

func (r capRow) Scan(dest ...any) error {
	if r.err != nil {
		return r.err
	}
	*(dest[0].(*int64)) = r.v
	return nil
}

type capBackend struct {
	balances map[int64]int64
	keys     map[string]bool
	lastTx   *capTx
}

type capTx struct {
	b          *capBackend
	stagedBal  map[int64]int64
	stagedKeys map[string]bool
	lockOrder  []int64
	committed  bool
	rolledBack bool
}

func (t *capTx) Begin(ctx context.Context) (pgx.Tx, error) { return nil, nil }
func (t *capTx) Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error) { return nil, nil }
func (t *capTx) SendBatch(ctx context.Context, b *pgx.Batch) pgx.BatchResults { return nil }
func (t *capTx) Commit(ctx context.Context) error {
	t.committed = true
	t.b.balances = t.stagedBal
	t.b.keys = t.stagedKeys
	return nil
}
func (t *capTx) Rollback(ctx context.Context) error {
	if t.committed {
		return pgx.ErrTxClosed
	}
	t.rolledBack = true
	return nil
}
func (t *capTx) QueryRow(ctx context.Context, sql string, args ...any) pgx.Row {
	if !strings.Contains(strings.ToUpper(sql), "FOR UPDATE") {
		return capRow{err: errors.New("missing FOR UPDATE")}
	}
	id := args[0].(int64)
	t.lockOrder = append(t.lockOrder, id)
	bal, ok := t.stagedBal[id]
	if !ok {
		return capRow{err: pgx.ErrNoRows}
	}
	return capRow{v: bal}
}
func (t *capTx) Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error) {
	u := strings.ToUpper(sql)
	if strings.Contains(u, "INSERT INTO IDEMPOTENCY_KEYS") {
		k := args[0].(string)
		if t.stagedKeys[k] {
			return pgconn.CommandTag{}, &pgconn.PgError{Code: "23505", Message: "duplicate key"}
		}
		t.stagedKeys[k] = true
		return pgconn.NewCommandTag("INSERT 0 1", 1), nil
	}
	amt := args[0].(int64)
	id := args[1].(int64)
	if strings.Contains(sql, "-") {
		t.stagedBal[id] -= amt
	} else if strings.Contains(sql, "+") {
		t.stagedBal[id] += amt
	}
	return pgconn.NewCommandTag("UPDATE 1", 1), nil
}

func (b *capBackend) Ping(ctx context.Context) error { return nil }
func (b *capBackend) Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error) { return pgconn.CommandTag{}, nil }
func (b *capBackend) Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error) { return nil, nil }
func (b *capBackend) QueryRow(ctx context.Context, sql string, args ...any) pgx.Row { return nil }
func (b *capBackend) SendBatch(ctx context.Context, batch *pgx.Batch) pgx.BatchResults { return nil }
func (b *capBackend) BeginTx(ctx context.Context, opts pgx.TxOptions) (pgx.Tx, error) {
	sb := make(map[int64]int64, len(b.balances))
	for k, v := range b.balances {
		sb[k] = v
	}
	sk := make(map[string]bool, len(b.keys))
	for k, v := range b.keys {
		sk[k] = v
	}
	b.lastTx = &capTx{b: b, stagedBal: sb, stagedKeys: sk}
	return b.lastTx, nil
}

func TestWalletGRPC_Capstone(t *testing.T) {
	cb := &capBackend{
		balances: map[int64]int64{100: 1000, 50: 200},
		keys:     map[string]bool{},
	}
	pgxpool.SetTestBackend(cb)
	pool, _ := pgxpool.New(context.Background(), "postgres://localhost/wallet")
	srv := NewWalletGRPCServer(pool)

	// 1. Invalid args
	if _, err := srv.Transfer(context.Background(), TransferReq{IdempotencyKey: "", FromID: 100, ToID: 50, Amount: 10}); status.Code(err) != codes.InvalidArgument {
		t.Fatalf("empty key code = %s, want InvalidArgument", status.Code(err))
	}

	// 2. Successful transfer 100 -> 50 (lock order must be [50, 100]!)
	resp, err := srv.Transfer(context.Background(), TransferReq{IdempotencyKey: "tx-1", FromID: 100, ToID: 50, Amount: 400})
	if err != nil {
		t.Fatalf("Transfer failed: %v", err)
	}
	if resp.NewFromBalance != 600 || resp.NewToBalance != 600 {
		t.Fatalf("unexpected balances in resp: %+v", resp)
	}
	if len(cb.lastTx.lockOrder) != 2 || cb.lastTx.lockOrder[0] != 50 || cb.lastTx.lockOrder[1] != 100 {
		t.Fatalf("lockOrder = %v, want [50 100]", cb.lastTx.lockOrder)
	}

	// 3. Duplicate idempotency key -> AlreadyExists
	if _, err := srv.Transfer(context.Background(), TransferReq{IdempotencyKey: "tx-1", FromID: 100, ToID: 50, Amount: 400}); status.Code(err) != codes.AlreadyExists {
		t.Fatalf("duplicate key code = %s, want AlreadyExists", status.Code(err))
	}

	// 4. Insufficient funds -> FailedPrecondition + rollback
	if _, err := srv.Transfer(context.Background(), TransferReq{IdempotencyKey: "tx-2", FromID: 100, ToID: 50, Amount: 9999}); status.Code(err) != codes.FailedPrecondition {
		t.Fatalf("insufficient funds code = %s, want FailedPrecondition", status.Code(err))
	}
	if !cb.lastTx.rolledBack {
		t.Fatal("tx must rollback on insufficient funds")
	}

	// 5. Missing account -> NotFound
	if _, err := srv.Transfer(context.Background(), TransferReq{IdempotencyKey: "tx-3", FromID: 100, ToID: 999, Amount: 10}); status.Code(err) != codes.NotFound {
		t.Fatalf("missing account code = %s, want NotFound", status.Code(err))
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Порядок шагов внутри транзакции",
        content:
          "1) Валидация входа → 2) `BeginTx` + `defer tx.Rollback(ctx)` → 3) `INSERT INTO idempotency_keys` (проверь `*pgconn.PgError` `23505` → `AlreadyExists`) → 4) `FOR UPDATE` в порядке `[min, max]` → 5) проверка баланса (`FailedPrecondition`) → 6) 2 `UPDATE` → 7) `Commit`.",
      },
      {
        level: 2,
        title: "Возврат новых балансов",
        content:
          "Поскольку ты уже прочитал `balances[req.FromID]` и `balances[req.ToID]` на шаге `FOR UPDATE`, после успешного `tx.Commit(ctx)` просто верни `TransferResp{NewFromBalance: balances[req.FromID] - req.Amount, NewToBalance: balances[req.ToID] + req.Amount}`!",
      },
      {
        level: 3,
        title: "Проверка 23505",
        content:
          "`var pgErr *pgconn.PgError; if errors.As(err, &pgErr) && pgErr.Code == \"23505\" { return TransferResp{}, status.Error(codes.AlreadyExists, \"duplicate transfer\") }`.",
      },
    ],
    solutionCode: `package walletgrpc

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type TransferReq struct {
	IdempotencyKey string
	FromID         int64
	ToID           int64
	Amount         int64
}

type TransferResp struct {
	NewFromBalance int64
	NewToBalance   int64
}

type WalletGRPCServer struct {
	pool *pgxpool.Pool
}

func NewWalletGRPCServer(pool *pgxpool.Pool) *WalletGRPCServer {
	return &WalletGRPCServer{pool: pool}
}

func (s *WalletGRPCServer) Transfer(ctx context.Context, req TransferReq) (TransferResp, error) {
	if req.IdempotencyKey == "" || req.Amount <= 0 || req.FromID == req.ToID {
		return TransferResp{}, status.Error(codes.InvalidArgument, "invalid transfer parameters")
	}

	tx, err := s.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return TransferResp{}, status.Error(codes.Internal, "failed to begin transaction")
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx, "INSERT INTO idempotency_keys (key) VALUES ($1)", req.IdempotencyKey); err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return TransferResp{}, status.Error(codes.AlreadyExists, "duplicate transfer")
		}
		return TransferResp{}, status.Error(codes.Internal, "failed to record idempotency key")
	}

	order := [2]int64{req.FromID, req.ToID}
	if order[0] > order[1] {
		order[0], order[1] = order[1], order[0]
	}

	balances := make(map[int64]int64, 2)
	for _, id := range order {
		var bal int64
		err := tx.QueryRow(ctx, "SELECT balance FROM accounts WHERE id = $1 FOR UPDATE", id).Scan(&bal)
		if errors.Is(err, pgx.ErrNoRows) {
			return TransferResp{}, status.Error(codes.NotFound, "account not found")
		}
		if err != nil {
			return TransferResp{}, status.Error(codes.Internal, "failed to lock account")
		}
		balances[id] = bal
	}

	if balances[req.FromID] < req.Amount {
		return TransferResp{}, status.Error(codes.FailedPrecondition, "insufficient funds")
	}

	if _, err := tx.Exec(ctx, "UPDATE accounts SET balance = balance - $1 WHERE id = $2", req.Amount, req.FromID); err != nil {
		return TransferResp{}, status.Error(codes.Internal, "failed to debit account")
	}
	if _, err := tx.Exec(ctx, "UPDATE accounts SET balance = balance + $1 WHERE id = $2", req.Amount, req.ToID); err != nil {
		return TransferResp{}, status.Error(codes.Internal, "failed to credit account")
	}

	if err := tx.Commit(ctx); err != nil {
		return TransferResp{}, status.Error(codes.Internal, "failed to commit transaction")
	}

	return TransferResp{
		NewFromBalance: balances[req.FromID] - req.Amount,
		NewToBalance:   balances[req.ToID] + req.Amount,
	}, nil
}
`,
    solutionExplanation:
      "Поздравляю! Ты только что написал реальный финтех-эндпоинт: идемпотентность через уникальный ключ Postgres + deadlock-free блокировки `FOR UPDATE` + строгий маппинг в gRPC status codes.",
  },
];
