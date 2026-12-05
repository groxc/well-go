import type { CourseModule, CourseTask } from "@/types/course";

export const mod3Http: CourseModule = {
  slug: "http-production",
  order: 3,
  title: "HTTP-серверы в Go: net/http (1.22+), Middlewares & Shutdown",
  shortTitle: "HTTP Серверы",
  subtitle: "Роутинг Go 1.22, защита от Slowloris, цепочка Middleware, JSON-валидация и Graceful Shutdown",
  description:
    "Почему в современном Go часто не нужны тяжёлые фреймворки: новый http.ServeMux с методами и path-параметрами, правильная конфигурация http.Server, обёртки ResponseWriter для логирования статусов, типизированные ключи context и безупречный Graceful Shutdown.",
  accent: "emerald",
  icon: "globe",
  estimatedHours: "4–5 часов",
  skills: [
    "Go 1.22 http.ServeMux",
    "http.Server timeouts",
    "Middleware pipelines",
    "MaxBytesReader & JSON",
    "Typed context.WithValue",
    "Graceful Shutdown",
  ],
  theory: [
    {
      id: "http-go122-routing",
      title: "Новый net/http (Go 1.22+) и защита http.Server от Slowloris",
      badge: "Go 1.22+",
      levelTag: "Production HTTP",
      summary:
        "Начиная с Go 1.22 стандартный `http.ServeMux` поддерживает HTTP-методы и wildcards (`GET /api/v1/orders/{id}`), `r.PathValue(\"id\")` и автоматический `405 Method Not Allowed` с заголовком `Allow`.",
      paragraphs: [
        "Главное табу продакшна: **никогда не используй `http.ListenAndServe(\":8080\", mux)`**! Под капотом он создаёт `&http.Server{}` с НУЛЕВЫМИ (бесконечными) таймаутами. Один злоумышленник с атакой Slowloris (открыл 5000 соединений и шлёт по 1 байту заголовка в минуту) мгновенно положит сервер.",
        "Всегда конструируй явный `&http.Server{}` с 4 таймаутами: `ReadHeaderTimeout: 5 * time.Second` (главная защита от Slowloris), `ReadTimeout: 10 * time.Second`, `WriteTimeout: 15 * time.Second`, `IdleTimeout: 60 * time.Second`, `MaxHeaderBytes: 1 << 20`.",
        "При декодировании JSON-тела запроса используй `r.Body = http.MaxBytesReader(w, r.Body, 1<<20)` (защита от OOM на гигантском payload!) и `dec := json.NewDecoder(r.Body); dec.DisallowUnknownFields()` — чтобы ловить опечатки клиентов в полях JSON.",
      ],
      codeExample: {
        filename: "server.go",
        language: "go",
        code: `mux := http.NewServeMux()
mux.HandleFunc("GET /api/v1/orders/{id}", func(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]string{"id": id})
})

srv := &http.Server{
	Addr:              ":8080",
	Handler:           mux,
	ReadHeaderTimeout: 5 * time.Second,
	ReadTimeout:       10 * time.Second,
	WriteTimeout:      15 * time.Second,
	IdleTimeout:       60 * time.Second,
}`,
        caption: "Безопасный http.Server с Go 1.22 роутингом и всеми таймаутами",
      },
      antiPattern: {
        title: "http.ListenAndServe без таймаутов и без Graceful Shutdown",
        badCode: `// ОПАСНО: бесконечные таймауты + мгновенный обрыв запросов при деплое!
http.HandleFunc("/orders", handleOrders)
log.Fatal(http.ListenAndServe(":8080", nil))`,
        goodCode: `ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
defer stop()

go func() { _ = srv.ListenAndServe() }()
<-ctx.Done()

shutCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
defer cancel()
_ = srv.Shutdown(shutCtx)`,
        explanation:
          "При деплое в Kubernetes под получает `SIGTERM`. `srv.Shutdown(shutCtx)` перестаёт принимать новые соединения, но даёт до 10 секунд на завершение уже выполняющихся HTTP-запросов и транзакций в Postgres.",
      },
    },
    {
      id: "http-middlewares",
      title: "Цепочка Middlewares, захват Status Code и Context Keys",
      badge: "Middleware",
      levelTag: "Architecture",
      summary:
        "Middleware в Go — это простая и компонуемая функция `func(http.Handler) http.Handler`. Разберём порядок слоёв, захват HTTP-кода ответа и безопасное хранение данных в `r.Context()`.",
      paragraphs: [
        "Стандартный порядок middleware снаружи внутрь: `RequestID` → `Logger` → `Recovery` → `CORS` → `Auth` → `Business Handler`. Почему `Recovery` должен быть внутри `Logger` (или сразу после)? Чтобы при панике в хендлере `Recovery` поймал её, записал 500, а `Logger` корректно залогировал статус 500 и latency!",
        "У `http.ResponseWriter` нет метода `StatusCode()`. Чтобы логгер или метрики Prometheus знали, какой код вернул хендлер, создают обёртку `type statusRecorder struct { http.ResponseWriter; status int }` с дефолтным `status: http.StatusOK` (ведь если хендлер вызвал сразу `w.Write(...)` без `WriteHeader`, Go неявно отправляет 200 OK!).",
        "Никогда не используй `string` как ключ в `context.WithValue(ctx, \"user_id\", id)` — разные пакеты могут случайно перезаписать ключ друг друга! Всегда объявляй неэкспортируемый тип `type userCtxKey struct{}` и пиши пару хелперов `WithUser` / `UserFromContext`.",
      ],
      codeExample: {
        filename: "middleware.go",
        language: "go",
        code: `type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (sr *statusRecorder) WriteHeader(code int) {
	sr.status = code
	sr.ResponseWriter.WriteHeader(code)
}

func RecoveryMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusInternalServerError)
				_, _ = w.Write([]byte(\`{"error":"internal server error"}\`))
			}
		}()
		next.ServeHTTP(w, r)
	})
}`,
        caption: "statusRecorder для захвата HTTP-статуса и RecoveryMiddleware с defer recover()",
      },
    },
  ],
};

export const mod3Tasks: CourseTask[] = [
  {
    id: "m3-http-mux-crud",
    moduleSlug: "http-production",
    order: 1,
    title: "REST API на Go 1.22 ServeMux + MaxBytesReader",
    subtitle: "Маршруты с {id}, DisallowUnknownFields, защита от больших тел и коды 201/400/404/413",
    difficulty: "middle",
    xp: 170,
    estimatedMinutes: 18,
    levelBadge: "net/http 1.22",
    tags: ["net/http", "ServeMux", "JSON", "MaxBytesReader", "httptest"],
    kind: "go-test",
    scenario:
      "Собери REST API для трекера задач на чистом `http.NewServeMux()` (Go 1.22+): `POST /api/v1/tasks` и `GET /api/v1/tasks/{id}`. Защити эндпоинт создания от гигантских JSON-тел (`MaxBytesReader`, лимит 1024 байта) и неизвестных полей (`DisallowUnknownFields`).",
    requirements: [
      "`NewHandler()` возвращает `http.Handler` с двумя маршрутами: `POST /api/v1/tasks` и `GET /api/v1/tasks/{id}`.",
      "В `POST /api/v1/tasks`: ограничь тело запроса до `1024` байт через `http.MaxBytesReader(w, r.Body, 1024)`. Декодируй JSON в `CreateTaskReq` с `dec.DisallowUnknownFields()`.",
      "Если тело > 1024 байт (`*http.MaxBytesError` через `errors.As`) → верни `413 Request Entity Too Large`. Если невалидный JSON, лишние поля или пустой `Title` → `400 Bad Request`.",
      "При успехе сохрани задачу с `ID` (например `\"t-1\"`, `\"t-2\"` потокобезопасно под `sync.RWMutex`), поставь `Content-Type: application/json`, статус `201 Created` и верни JSON задачи.",
      "В `GET /api/v1/tasks/{id}`: прочитай `r.PathValue(\"id\")`. Если задачи нет → `404 Not Found`, если есть → `200 OK` с JSON задачи.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package taskapi

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"sync"
)

type Task struct {
	ID    string \`json:"id"\`
	Title string \`json:"title"\`
	Done  bool   \`json:"done"\`
}

type CreateTaskReq struct {
	Title string \`json:"title"\`
}

type Server struct {
	mu    sync.RWMutex
	seq   int
	tasks map[string]Task
}

func NewHandler() http.Handler {
	_ = json.NewDecoder
	_ = errors.As
	_ = fmt.Sprintf
	_ = strings.TrimSpace

	s := &Server{tasks: make(map[string]Task)}
	mux := http.NewServeMux()
	// TODO: зарегистрируй "POST /api/v1/tasks" и "GET /api/v1/tasks/{id}"
	_ = s
	return mux
}
`,
    goTestCode: `package taskapi

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestTaskAPI_CreateAndGet(t *testing.T) {
	h := NewHandler()

	// Create valid task
	req := httptest.NewRequest(http.MethodPost, "/api/v1/tasks", strings.NewReader(\`{"title":"Learn pgx"}\`))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)

	if rec.Code != http.StatusCreated {
		t.Fatalf("POST status = %d, want 201; body=%s", rec.Code, rec.Body.String())
	}
	var created Task
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatalf("invalid JSON response: %v", err)
	}
	if created.ID == "" || created.Title != "Learn pgx" {
		t.Fatalf("unexpected created task: %+v", created)
	}

	// Get created task
	reqGet := httptest.NewRequest(http.MethodGet, "/api/v1/tasks/"+created.ID, nil)
	recGet := httptest.NewRecorder()
	h.ServeHTTP(recGet, reqGet)
	if recGet.Code != http.StatusOK {
		t.Fatalf("GET status = %d, want 200", recGet.Code)
	}
	var fetched Task
	_ = json.Unmarshal(recGet.Body.Bytes(), &fetched)
	if fetched != created {
		t.Fatalf("GET returned %+v, want %+v", fetched, created)
	}

	// Get missing task -> 404
	req404 := httptest.NewRequest(http.MethodGet, "/api/v1/tasks/missing-id", nil)
	rec404 := httptest.NewRecorder()
	h.ServeHTTP(rec404, req404)
	if rec404.Code != http.StatusNotFound {
		t.Fatalf("GET missing status = %d, want 404", rec404.Code)
	}
}

func TestTaskAPI_ValidationAndMaxBytes(t *testing.T) {
	h := NewHandler()

	// Unknown field -> 400
	reqUnk := httptest.NewRequest(http.MethodPost, "/api/v1/tasks", strings.NewReader(\`{"title":"ok","hacker":true}\`))
	recUnk := httptest.NewRecorder()
	h.ServeHTTP(recUnk, reqUnk)
	if recUnk.Code != http.StatusBadRequest {
		t.Fatalf("unknown field status = %d, want 400 (включи DisallowUnknownFields!)", recUnk.Code)
	}

	// Empty title -> 400
	reqEmpty := httptest.NewRequest(http.MethodPost, "/api/v1/tasks", strings.NewReader(\`{"title":"   "}\`))
	recEmpty := httptest.NewRecorder()
	h.ServeHTTP(recEmpty, reqEmpty)
	if recEmpty.Code != http.StatusBadRequest {
		t.Fatalf("empty title status = %d, want 400", recEmpty.Code)
	}

	// Oversized payload (> 1024 bytes) -> 413
	huge := bytes.NewBufferString(\`{"title":"\`)
	huge.WriteString(strings.Repeat("a", 1500))
	huge.WriteString(\`"}\`)
	reqBig := httptest.NewRequest(http.MethodPost, "/api/v1/tasks", huge)
	recBig := httptest.NewRecorder()
	h.ServeHTTP(recBig, reqBig)
	if recBig.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("oversized body status = %d, want 413 (используй http.MaxBytesReader!)", recBig.Code)
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Обработка MaxBytesError",
        content:
          "Оберни `r.Body = http.MaxBytesReader(w, r.Body, 1024)`. При ошибке `dec.Decode(&req)` проверь `var maxErr *http.MaxBytesError; if errors.As(err, &maxErr)` → `http.StatusRequestEntityTooLarge` (413), иначе `400`.",
      },
      {
        level: 2,
        title: "Go 1.22 роуты",
        content:
          "Пиши `mux.HandleFunc(\"POST /api/v1/tasks\", s.handleCreate)` и `mux.HandleFunc(\"GET /api/v1/tasks/{id}\", s.handleGet)`. Внутри `handleGet` бери `id := r.PathValue(\"id\")`.",
      },
      {
        level: 3,
        title: "Запись JSON ответа",
        content:
          "Всегда ставь `w.Header().Set(\"Content-Type\", \"application/json\")` ДО вызова `w.WriteHeader(status)`!",
      },
    ],
    solutionCode: `package taskapi

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"sync"
)

type Task struct {
	ID    string \`json:"id"\`
	Title string \`json:"title"\`
	Done  bool   \`json:"done"\`
}

type CreateTaskReq struct {
	Title string \`json:"title"\`
}

type Server struct {
	mu    sync.RWMutex
	seq   int
	tasks map[string]Task
}

func NewHandler() http.Handler {
	s := &Server{tasks: make(map[string]Task)}
	mux := http.NewServeMux()
	mux.HandleFunc("POST /api/v1/tasks", s.handleCreate)
	mux.HandleFunc("GET /api/v1/tasks/{id}", s.handleGet)
	return mux
}

func (s *Server) handleCreate(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 1024)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()

	var req CreateTaskReq
	if err := dec.Decode(&req); err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			http.Error(w, "payload too large", http.StatusRequestEntityTooLarge)
			return
		}
		http.Error(w, "invalid json", http.StatusBadRequest)
		return
	}

	req.Title = strings.TrimSpace(req.Title)
	if req.Title == "" {
		http.Error(w, "title is required", http.StatusBadRequest)
		return
	}

	s.mu.Lock()
	s.seq++
	t := Task{
		ID:    fmt.Sprintf("t-%d", s.seq),
		Title: req.Title,
	}
	s.tasks[t.ID] = t
	s.mu.Unlock()

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	_ = json.NewEncoder(w).Encode(t)
}

func (s *Server) handleGet(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	s.mu.RLock()
	task, ok := s.tasks[id]
	s.mu.RUnlock()

	if !ok {
		http.Error(w, "task not found", http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(task)
}
`,
    solutionExplanation:
      "`http.MaxBytesReader` отсекает DoS-запросы ещё на этапе чтения сокета, `DisallowUnknownFields` ловит ошибки контракта, а Go 1.22 `ServeMux` даёт чистый роутинг без внешних библиотек.",
  },
  {
    id: "m3-http-middleware-pipeline",
    moduleSlug: "http-production",
    order: 2,
    title: "Middleware Pipeline: Recovery + Status Logger",
    subtitle: "Кастомный ResponseWriter, defer recover() и правильный порядок обёрток",
    difficulty: "middle-plus",
    xp: 180,
    estimatedMinutes: 18,
    levelBadge: "Middleware",
    tags: ["http.Handler", "middleware", "recover", "ResponseWriter"],
    kind: "go-test",
    scenario:
      "Один из хендлеров в проде иногда паникует (`nil pointer dereference`). Напиши два middleware: `RecoverMiddleware` (перехватывает панику и отвечает `500` JSON `{\"error\":\"internal\"}`) и `MetricsMiddleware` (оборачивает `http.ResponseWriter`, перехватывает реальный status code — включая неявный `200 OK`! — и вызывает callback `onDone(method, path, status)`). Плюс функцию `Chain(h, mws...)`!",
    requirements: [
      "`RecoverMiddleware(next)`: ловит любую панику через `defer func() { if r := recover(); r != nil { ... } }()`, ставит `Content-Type: application/json`, `WriteHeader(500)` и пишет `{\"error\":\"internal\"}`.",
      "`MetricsMiddleware(onDone func(method, path string, status int)) func(http.Handler) http.Handler`: оборачивает `w` в `statusRecorder` с дефолтным `status: http.StatusOK`, вызывает `next.ServeHTTP(rec, r)`, а затем `onDone(r.Method, r.URL.Path, rec.status)`.",
      "`Chain(h http.Handler, mws ...func(http.Handler) http.Handler) http.Handler`: применяет middleware так, чтобы `mws[0]` был САМЫМ ВНЕШНИМ (выполнялся первым!).",
      "При комбинации `Chain(panickingHandler, MetricsMiddleware(cb), RecoverMiddleware)` паника должна пойматься `RecoverMiddleware`, а `MetricsMiddleware` должен записать `status == 500`!",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package httpmw

import "net/http"

func RecoverMiddleware(next http.Handler) http.Handler {
	// TODO: defer recover() -> 500 JSON {"error":"internal"}
	return next
}

func MetricsMiddleware(onDone func(method, path string, status int)) func(http.Handler) http.Handler {
	// TODO: statusRecorder + onDone(r.Method, r.URL.Path, rec.status)
	return func(next http.Handler) http.Handler {
		return next
	}
}

func Chain(h http.Handler, mws ...func(http.Handler) http.Handler) http.Handler {
	// TODO: примени mws в обратном порядке, чтобы mws[0] стал внешним слоем
	return h
}
`,
    goTestCode: `package httpmw

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestMiddleware_RecoverAndMetrics(t *testing.T) {
	var gotMethod, gotPath string
	var gotStatus int

	panicHandler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		panic("nil pointer boom")
	})

	h := Chain(
		panicHandler,
		MetricsMiddleware(func(m, p string, s int) {
			gotMethod, gotPath, gotStatus = m, p, s
		}),
		RecoverMiddleware,
	)

	req := httptest.NewRequest(http.MethodPost, "/pay", nil)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)

	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), "internal") {
		t.Fatalf("unexpected body: %s", rec.Body.String())
	}
	if gotMethod != "POST" || gotPath != "/pay" || gotStatus != 500 {
		t.Fatalf("metrics recorded (%s, %s, %d), want (POST, /pay, 500)", gotMethod, gotPath, gotStatus)
	}
}

func TestMetricsMiddleware_Implicit200AndExplicit204(t *testing.T) {
	var statuses []int
	mw := MetricsMiddleware(func(_, _ string, s int) {
		statuses = append(statuses, s)
	})

	// Хендлер пишет тело БЕЗ явного WriteHeader -> статус должен быть 200!
	h200 := mw(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte("ok"))
	}))
	h200.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", "/ok", nil))

	// Явный 204
	h204 := mw(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	}))
	h204.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("DELETE", "/item", nil))

	if len(statuses) != 2 || statuses[0] != 200 || statuses[1] != 204 {
		t.Fatalf("statuses = %v, want [200 204]", statuses)
	}
}
`,
    hints: [
      {
        level: 1,
        title: "statusRecorder",
        content:
          "Определи `type statusRecorder struct { http.ResponseWriter; status int }` и инициализируй `&statusRecorder{ResponseWriter: w, status: http.StatusOK}`. Переопредели `WriteHeader(code int)`.",
      },
      {
        level: 2,
        title: "Порядок в Chain",
        content:
          "Чтобы `mws[0]` оборачивал `mws[1](h)`, итерируйся с конца: `for i := len(mws) - 1; i >= 0; i-- { h = mws[i](h) }`!",
      },
      {
        level: 3,
        title: "RecoverMiddleware",
        content:
          "Внутри `http.HandlerFunc` поставь `defer func() { if rec := recover(); rec != nil { w.Header().Set(\"Content-Type\", \"application/json\"); w.WriteHeader(http.StatusInternalServerError); _, _ = w.Write([]byte(`{\"error\":\"internal\"}`)) } }()`.",
      },
    ],
    solutionCode: `package httpmw

import "net/http"

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (sr *statusRecorder) WriteHeader(code int) {
	sr.status = code
	sr.ResponseWriter.WriteHeader(code)
}

func RecoverMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusInternalServerError)
				_, _ = w.Write([]byte(\`{"error":"internal"}\`))
			}
		}()
		next.ServeHTTP(w, r)
	})
}

func MetricsMiddleware(onDone func(method, path string, status int)) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			rec := &statusRecorder{
				ResponseWriter: w,
				status:         http.StatusOK,
			}
			next.ServeHTTP(rec, r)
			if onDone != nil {
				onDone(r.Method, r.URL.Path, rec.status)
			}
		})
	}
}

func Chain(h http.Handler, mws ...func(http.Handler) http.Handler) http.Handler {
	for i := len(mws) - 1; i >= 0; i-- {
		h = mws[i](h)
	}
	return h
}
`,
    solutionExplanation:
      "Обратный проход в `Chain` гарантирует интуитивный порядок `Chain(h, Logger, Recover, Auth)`: сначала заходит запрос в Logger, затем Recover, затем Auth, затем бизнес-хендлер.",
  },
  {
    id: "m3-http-bearer-auth-ctx",
    moduleSlug: "http-production",
    order: 3,
    title: "Bearer Auth + Типизированный Context + RBAC",
    subtitle: "Безопасное извлечение Bearer-токена, приватный context key и проверка ролей",
    difficulty: "middle-plus",
    xp: 175,
    estimatedMinutes: 16,
    levelBadge: "Auth & Context",
    tags: ["auth", "context.WithValue", "middleware", "RBAC"],
    kind: "go-test",
    scenario:
      "Реализуй пару middleware для защищённого API: 1) `AuthMiddleware(verifier)` — парсит заголовок `Authorization: Bearer <token>`, проверяет токен через `verifier(token)` и прокидывает `Claims` в `r.Context()` через приватный тип ключа (никаких `string`-ключей!); 2) `RequireRole(role)` — пропускает только пользователей с нужной ролью, иначе возвращает `403 Forbidden`.",
    requirements: [
      "`ClaimsFromContext(ctx context.Context) (Claims, bool)` извлекает `Claims` по приватному ключу `claimsKey{}`.",
      "`AuthMiddleware`: если заголовок `Authorization` отсутствует, не начинается с `\"Bearer \"` (именно с пробелом) или токен пуст → `401 Unauthorized`.",
      "Вызывает `verifier(token)`: при ошибке → `401 Unauthorized`. При успехе кладёт `claims` в контекст (`r.WithContext(...)`) и вызывает `next.ServeHTTP`.",
      "`RequireRole(role string)`: достаёт `Claims` из контекста; если их нет → `401 Unauthorized`; если `claims.Role != role` → `403 Forbidden`; иначе вызывает `next`.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package authmw

import (
	"context"
	"net/http"
	"strings"
)

type Claims struct {
	UserID string
	Role   string
}

type claimsKey struct{}

func ClaimsFromContext(ctx context.Context) (Claims, bool) {
	// TODO: извлеки Claims из ctx
	return Claims{}, false
}

func AuthMiddleware(verifier func(token string) (Claims, error)) func(http.Handler) http.Handler {
	_ = strings.CutPrefix
	// TODO: проверь Authorization: Bearer <token>, прокинь Claims в контекст
	return func(next http.Handler) http.Handler {
		return next
	}
}

func RequireRole(role string) func(http.Handler) http.Handler {
	// TODO: проверь ClaimsFromContext и совпадение Role (401 / 403)
	return func(next http.Handler) http.Handler {
		return next
	}
}
`,
    goTestCode: `package authmw

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestAuthAndRBAC(t *testing.T) {
	verifier := func(tok string) (Claims, error) {
		switch tok {
		case "admin-jwt":
			return Claims{UserID: "u1", Role: "admin"}, nil
		case "user-jwt":
			return Claims{UserID: "u2", Role: "user"}, nil
		default:
			return Claims{}, errors.New("invalid token")
		}
	}

	var seen Claims
	final := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		c, ok := ClaimsFromContext(r.Context())
		if !ok {
			t.Error("claims missing in handler")
		}
		seen = c
		w.WriteHeader(http.StatusOK)
	})

	h := AuthMiddleware(verifier)(RequireRole("admin")(final))

	// 1. No header -> 401
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/admin", nil))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("no header status = %d, want 401", rec.Code)
	}

	// 2. Bad prefix -> 401
	reqBad := httptest.NewRequest("GET", "/admin", nil)
	reqBad.Header.Set("Authorization", "Basic abc")
	recBad := httptest.NewRecorder()
	h.ServeHTTP(recBad, reqBad)
	if recBad.Code != http.StatusUnauthorized {
		t.Fatalf("bad scheme status = %d, want 401", recBad.Code)
	}

	// 3. Valid user token, wrong role -> 403
	reqUser := httptest.NewRequest("GET", "/admin", nil)
	reqUser.Header.Set("Authorization", "Bearer user-jwt")
	recUser := httptest.NewRecorder()
	h.ServeHTTP(recUser, reqUser)
	if recUser.Code != http.StatusForbidden {
		t.Fatalf("wrong role status = %d, want 403", recUser.Code)
	}

	// 4. Valid admin token -> 200
	reqAdm := httptest.NewRequest("GET", "/admin", nil)
	reqAdm.Header.Set("Authorization", "Bearer admin-jwt")
	recAdm := httptest.NewRecorder()
	h.ServeHTTP(recAdm, reqAdm)
	if recAdm.Code != http.StatusOK || seen.UserID != "u1" {
		t.Fatalf("admin status = %d seen=%+v, want 200 u1", recAdm.Code, seen)
	}
}
`,
    hints: [
      {
        level: 1,
        title: "strings.CutPrefix",
        content:
          "В Go 1.20+ очень удобно парсить Bearer через `token, ok := strings.CutPrefix(r.Header.Get(\"Authorization\"), \"Bearer \")`. Не забудь `token = strings.TrimSpace(token)` и проверку `if !ok || token == \"\"`!",
      },
      {
        level: 2,
        title: "Проброс контекста",
        content:
          "`ctx := context.WithValue(r.Context(), claimsKey{}, claims)` и затем `next.ServeHTTP(w, r.WithContext(ctx))`.",
      },
      {
        level: 3,
        title: "RequireRole",
        content:
          "Вызови `claims, ok := ClaimsFromContext(r.Context())`. Если `!ok` — `401`, если `claims.Role != role` — `403`, иначе `next.ServeHTTP(w, r)`.",
      },
    ],
    solutionCode: `package authmw

import (
	"context"
	"net/http"
	"strings"
)

type Claims struct {
	UserID string
	Role   string
}

type claimsKey struct{}

func ClaimsFromContext(ctx context.Context) (Claims, bool) {
	c, ok := ctx.Value(claimsKey{}).(Claims)
	return c, ok
}

func AuthMiddleware(verifier func(token string) (Claims, error)) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			token, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
			token = strings.TrimSpace(token)
			if !ok || token == "" {
				http.Error(w, "unauthorized", http.StatusUnauthorized)
				return
			}
			claims, err := verifier(token)
			if err != nil {
				http.Error(w, "invalid token", http.StatusUnauthorized)
				return
			}
			ctx := context.WithValue(r.Context(), claimsKey{}, claims)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

func RequireRole(role string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			claims, ok := ClaimsFromContext(r.Context())
			if !ok {
				http.Error(w, "unauthorized", http.StatusUnauthorized)
				return
			}
			if claims.Role != role {
				http.Error(w, "forbidden", http.StatusForbidden)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}
`,
    solutionExplanation:
      "Разделение `AuthMiddleware` (аутентификация → 401) и `RequireRole` (авторизация → 403) + приватный `claimsKey{}` — классический продакшн-паттерн.",
  },
  {
    id: "m3-http-graceful-shutdown",
    moduleSlug: "http-production",
    order: 4,
    title: "Production http.Server + Graceful Shutdown",
    subtitle: "Настрой таймауты сервера и корректный drain активных соединений при отмене ctx",
    difficulty: "senior",
    xp: 200,
    estimatedMinutes: 18,
    levelBadge: "Lifecycle",
    tags: ["http.Server", "graceful-shutdown", "timeouts", "Slowloris"],
    kind: "go-test",
    scenario:
      "Напиши конструктор `NewProductionServer(addr, handler)` с защитой от Slowloris и функцию `RunWithGracefulShutdown(ctx, srv, lis, shutdownTimeout)`, которая поднимает сервер на переданном `net.Listener`, ждёт отмены `ctx` (симуляция `SIGTERM`), запускает `srv.Shutdown` с таймаутом и игнорирует штатную ошибку `http.ErrServerClosed`!",
    requirements: [
      "`NewProductionServer(addr string, h http.Handler) *http.Server`: выставляет `Addr: addr`, `Handler: h`, `ReadHeaderTimeout: 5 * time.Second`, `ReadTimeout: 10 * time.Second`, `WriteTimeout: 15 * time.Second`, `IdleTimeout: 60 * time.Second`.",
      "`RunWithGracefulShutdown(ctx, srv, lis, shutdownTimeout)`: запускает `srv.Serve(lis)` в отдельной горутине и шлёт не-`http.ErrServerClosed` ошибку в буферизованный канал `errCh := make(chan error, 1)`.",
      "Через `select` ждёт либо ошибку старта из `errCh`, либо `<-ctx.Done()`.",
      "При `<-ctx.Done()`: создаёт `shutCtx, cancel := context.WithTimeout(context.Background(), shutdownTimeout)`, вызывает `defer cancel()` и возвращает `srv.Shutdown(shutCtx)` (обрати внимание: базовый контекст `context.Background()`, а НЕ уже отменённый `ctx`!).",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package lifecycle

import (
	"context"
	"errors"
	"net"
	"net/http"
	"time"
)

func NewProductionServer(addr string, h http.Handler) *http.Server {
	_ = time.Second
	// TODO: создай *http.Server со всеми 4 таймаутами
	return &http.Server{Addr: addr, Handler: h}
}

func RunWithGracefulShutdown(
	ctx context.Context,
	srv *http.Server,
	lis net.Listener,
	shutdownTimeout time.Duration,
) error {
	_ = errors.Is
	// TODO: запусти srv.Serve(lis) в горутине, дождись ctx.Done() и вызови srv.Shutdown с context.Background()!
	return errors.New("not implemented")
}
`,
    goTestCode: `package lifecycle

import (
	"context"
	"io"
	"net"
	"net/http"
	"testing"
	"time"
)

func TestNewProductionServer_Timeouts(t *testing.T) {
	srv := NewProductionServer(":8080", http.NewServeMux())
	if srv.ReadHeaderTimeout != 5*time.Second ||
		srv.ReadTimeout != 10*time.Second ||
		srv.WriteTimeout != 15*time.Second ||
		srv.IdleTimeout != 60*time.Second {
		t.Fatalf("wrong timeouts: %+v", srv)
	}
}

func TestRunWithGracefulShutdown_DrainsInFlightRequest(t *testing.T) {
	started := make(chan struct{})
	mux := http.NewServeMux()
	mux.HandleFunc("GET /slow", func(w http.ResponseWriter, r *http.Request) {
		close(started)
		time.Sleep(80 * time.Millisecond)
		_, _ = w.Write([]byte("completed-cleanly"))
	})

	lis, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	srv := NewProductionServer(lis.Addr().String(), mux)

	ctx, cancel := context.WithCancel(context.Background())
	doneCh := make(chan error, 1)
	go func() {
		doneCh <- RunWithGracefulShutdown(ctx, srv, lis, 2*time.Second)
	}()

	respCh := make(chan string, 1)
	errCh := make(chan error, 1)
	go func() {
		resp, err := http.Get("http://" + lis.Addr().String() + "/slow")
		if err != nil {
			errCh <- err
			return
		}
		defer resp.Body.Close()
		b, _ := io.ReadAll(resp.Body)
		respCh <- string(b)
	}()

	// Ждём пока медленный запрос реально начнёт обрабатываться, и шлём SIGTERM (cancel)
	<-started
	cancel()

	select {
	case err := <-errCh:
		t.Fatalf("in-flight HTTP request failed during shutdown: %v", err)
	case body := <-respCh:
		if body != "completed-cleanly" {
			t.Fatalf("unexpected body: %q", body)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("timed out waiting for in-flight request")
	}

	if err := <-doneCh; err != nil {
		t.Fatalf("RunWithGracefulShutdown returned error: %v", err)
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Ловушка с контекстом при Shutdown",
        content:
          "Очень частый баг: передать в `context.WithTimeout(ctx, ...)` уже отменённый `ctx`! Тогда `srv.Shutdown` мгновенно вернёт `context.Canceled` и оборвёт все активные запросы! Всегда используй `context.WithTimeout(context.Background(), shutdownTimeout)`.",
      },
      {
        level: 2,
        title: "Буферизованный канал errCh",
        content:
          "Создай `errCh := make(chan error, 1)` (буфер 1, чтобы горутина не заблокировалась!). Внутри горутины: `if err := srv.Serve(lis); err != nil && !errors.Is(err, http.ErrServerClosed) { errCh <- err }`.",
      },
      {
        level: 3,
        title: "select между errCh и ctx.Done()",
        content:
          "В `select` обработай `case err := <-errCh: return err` и `case <-ctx.Done(): ... return srv.Shutdown(shutCtx)`.",
      },
    ],
    solutionCode: `package lifecycle

import (
	"context"
	"errors"
	"net"
	"net/http"
	"time"
)

func NewProductionServer(addr string, h http.Handler) *http.Server {
	return &http.Server{
		Addr:              addr,
		Handler:           h,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
}

func RunWithGracefulShutdown(
	ctx context.Context,
	srv *http.Server,
	lis net.Listener,
	shutdownTimeout time.Duration,
) error {
	errCh := make(chan error, 1)
	go func() {
		if err := srv.Serve(lis); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
		}
	}()

	select {
	case err := <-errCh:
		return err
	case <-ctx.Done():
		shutCtx, cancel := context.WithTimeout(context.Background(), shutdownTimeout)
		defer cancel()
		return srv.Shutdown(shutCtx)
	}
}
`,
    solutionExplanation:
      "Тест реально поднимает TCP-сервер на локальном порту, начинает 80ms запрос, отменяет контекст прямо посреди запроса и проверяет, что сервер дождался ответа `completed-cleanly` и завершился с `nil`!",
  },
  {
    id: "m3-http-repo-vertical-slice",
    moduleSlug: "http-production",
    order: 5,
    title: "Vertical Slice: HTTP Handler + Postgres Repository Interface",
    subtitle: "Связка net/http, валидации, интерфейса репозитория и маппинга доменных ошибок (404 / 409)",
    difficulty: "middle-plus",
    xp: 190,
    estimatedMinutes: 18,
    levelBadge: "HTTP + DB Layer",
    tags: ["clean-architecture", "http", "repository", "errors"],
    kind: "go-test",
    scenario:
      "Соединяем HTTP-слой с БД через интерфейс `UserRepo` (именно так тестируют хендлеры без поднятия реального Postgres!). Реализуй `POST /api/v1/users` (создание пользователя с обработкой `ErrEmailExists` → `409 Conflict`) и `GET /api/v1/users/{id}` (с обработкой `ErrNotFound` → `404 Not Found` и передачей `r.Context()` в репозиторий!).",
    requirements: [
      "`POST /api/v1/users`: декодирует `{email, name}`, валидирует `strings.Contains(email, \"@\")` и `name != \"\"` (иначе `400`). Вызывает `repo.Create(r.Context(), email, name)`.",
      "Маппинг ошибок в `POST`: `errors.Is(err, ErrEmailExists)` → `409 Conflict`; любая другая ошибка БД → `500 Internal Server Error` (не свети текст ошибки БД в теле!). Успех → `201 Created` + JSON `User`.",
      "`GET /api/v1/users/{id}`: парсит `id` через `strconv.ParseInt(r.PathValue(\"id\"), 10, 64)`. Если не число или `<= 0` → `400 Bad Request`. Вызывает `repo.GetByID(r.Context(), id)`.",
      "Маппинг ошибок в `GET`: `errors.Is(err, ErrNotFound)` → `404 Not Found`; другая ошибка → `500`. Успех → `200 OK` + JSON `User`.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package userhttp

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
)

var (
	ErrNotFound    = errors.New("user not found")
	ErrEmailExists = errors.New("email already exists")
)

type User struct {
	ID    int64  \`json:"id"\`
	Email string \`json:"email"\`
	Name  string \`json:"name"\`
}

type UserRepo interface {
	Create(ctx context.Context, email, name string) (User, error)
	GetByID(ctx context.Context, id int64) (User, error)
}

func NewUserRouter(repo UserRepo) http.Handler {
	_ = json.NewDecoder
	_ = strconv.ParseInt
	_ = strings.Contains
	mux := http.NewServeMux()
	// TODO: подключи POST /api/v1/users и GET /api/v1/users/{id}
	_ = repo
	return mux
}
`,
    goTestCode: `package userhttp

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

type mockRepo struct {
	users   map[int64]User
	emails  map[string]bool
	failDB  bool
	nextID  int64
}

func (m *mockRepo) Create(ctx context.Context, email, name string) (User, error) {
	if m.failDB {
		return User{}, errors.New("pq: secret connection string leaked")
	}
	if m.emails[email] {
		return User{}, fmt.Errorf("pg 23505: %w", ErrEmailExists)
	}
	m.nextID++
	u := User{ID: m.nextID, Email: email, Name: name}
	m.users[u.ID] = u
	m.emails[email] = true
	return u, nil
}

func (m *mockRepo) GetByID(ctx context.Context, id int64) (User, error) {
	if m.failDB {
		return User{}, errors.New("db timeout")
	}
	u, ok := m.users[id]
	if !ok {
		return User{}, fmt.Errorf("select user: %w", ErrNotFound)
	}
	return u, nil
}

func TestUserRouter_FullFlow(t *testing.T) {
	repo := &mockRepo{users: map[int64]User{}, emails: map[string]bool{}}
	h := NewUserRouter(repo)

	// 1. Create -> 201
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("POST", "/api/v1/users", strings.NewReader(\`{"email":"gopher@go.dev","name":"Rob"}\`)))
	if rec.Code != http.StatusCreated {
		t.Fatalf("POST status = %d, want 201", rec.Code)
	}
	var created User
	_ = json.Unmarshal(rec.Body.Bytes(), &created)
	if created.ID != 1 || created.Email != "gopher@go.dev" {
		t.Fatalf("unexpected user: %+v", created)
	}

	// 2. Duplicate email -> 409
	recDup := httptest.NewRecorder()
	h.ServeHTTP(recDup, httptest.NewRequest("POST", "/api/v1/users", strings.NewReader(\`{"email":"gopher@go.dev","name":"Rob2"}\`)))
	if recDup.Code != http.StatusConflict {
		t.Fatalf("duplicate status = %d, want 409", recDup.Code)
	}

	// 3. Invalid ID -> 400
	recBadID := httptest.NewRecorder()
	h.ServeHTTP(recBadID, httptest.NewRequest("GET", "/api/v1/users/abc", nil))
	if recBadID.Code != http.StatusBadRequest {
		t.Fatalf("bad id status = %d, want 400", recBadID.Code)
	}

	// 4. Not found -> 404
	rec404 := httptest.NewRecorder()
	h.ServeHTTP(rec404, httptest.NewRequest("GET", "/api/v1/users/999", nil))
	if rec404.Code != http.StatusNotFound {
		t.Fatalf("missing status = %d, want 404", rec404.Code)
	}

	// 5. DB error -> 500 without leaking raw DB error
	repo.failDB = true
	rec500 := httptest.NewRecorder()
	h.ServeHTTP(rec500, httptest.NewRequest("POST", "/api/v1/users", strings.NewReader(\`{"email":"new@go.dev","name":"Ken"}\`)))
	if rec500.Code != http.StatusInternalServerError {
		t.Fatalf("db err status = %d, want 500", rec500.Code)
	}
	if strings.Contains(rec500.Body.String(), "secret connection string") {
		t.Fatal("утечка сырой ошибки БД в HTTP-ответ!")
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Используй errors.Is для обёрнутых ошибок репозитория",
        content:
          "Репозиторий возвращает `fmt.Errorf(\"pg 23505: %w\", ErrEmailExists)` — поэтому сравнивай только через `errors.Is(err, ErrEmailExists)` и `errors.Is(err, ErrNotFound)`!",
      },
      {
        level: 2,
        title: "Скрывай внутренние ошибки",
        content:
          "В ветке `500` пиши статическое сообщение (`{\"error\":\"internal server error\"}`), никогда `err.Error()`.",
      },
      {
        level: 3,
        title: "Парсинг ID",
        content:
          "`id, err := strconv.ParseInt(r.PathValue(\"id\"), 10, 64); if err != nil || id <= 0 { ... 400 }`.",
      },
    ],
    solutionCode: `package userhttp

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
)

var (
	ErrNotFound    = errors.New("user not found")
	ErrEmailExists = errors.New("email already exists")
)

type User struct {
	ID    int64  \`json:"id"\`
	Email string \`json:"email"\`
	Name  string \`json:"name"\`
}

type UserRepo interface {
	Create(ctx context.Context, email, name string) (User, error)
	GetByID(ctx context.Context, id int64) (User, error)
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func NewUserRouter(repo UserRepo) http.Handler {
	mux := http.NewServeMux()

	mux.HandleFunc("POST /api/v1/users", func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Email string \`json:"email"\`
			Name  string \`json:"name"\`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json"})
			return
		}
		req.Email = strings.TrimSpace(req.Email)
		req.Name = strings.TrimSpace(req.Name)
		if !strings.Contains(req.Email, "@") || req.Name == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid email or name"})
			return
		}

		user, err := repo.Create(r.Context(), req.Email, req.Name)
		if errors.Is(err, ErrEmailExists) {
			writeJSON(w, http.StatusConflict, map[string]string{"error": "email already exists"})
			return
		}
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "internal server error"})
			return
		}
		writeJSON(w, http.StatusCreated, user)
	})

	mux.HandleFunc("GET /api/v1/users/{id}", func(w http.ResponseWriter, r *http.Request) {
		id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
		if err != nil || id <= 0 {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid id"})
			return
		}
		user, err := repo.GetByID(r.Context(), id)
		if errors.Is(err, ErrNotFound) {
			writeJSON(w, http.StatusNotFound, map[string]string{"error": "user not found"})
			return
		}
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "internal server error"})
			return
		}
		writeJSON(w, http.StatusOK, user)
	})

	return mux
}
`,
    solutionExplanation:
      "Чёткое разделение слоёв: HTTP-слой знает про JSON и статус-коды, но не знает про SQL — а репозиторий возвращает доменные ошибки, скрывая детали Postgres.",
  },
];
