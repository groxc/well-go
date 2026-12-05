import type { CourseTask } from "@/types/course";

const simplePgMockDriver = `package pgjunior

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"io"
	"strings"
	"sync"
)

type jState struct {
	mu       sync.Mutex
	users    map[int64]string
	balances []int64
	openRows int
	rowsErr  error
}

var jMock = &jState{}

func resetJMock(users map[int64]string, balances []int64) {
	jMock.mu.Lock()
	defer jMock.mu.Unlock()
	jMock.users = users
	jMock.balances = balances
	jMock.openRows = 0
	jMock.rowsErr = nil
}

type jDriver struct{}
type jConn struct{}

func init() {
	sql.Register("mockpg_jr", &jDriver{})
}

func (d *jDriver) Open(name string) (driver.Conn, error) { return &jConn{}, nil }
func (c *jConn) Prepare(q string) (driver.Stmt, error)   { return nil, errors.New("unused") }
func (c *jConn) Close() error                            { return nil }
func (c *jConn) Begin() (driver.Tx, error)               { return nil, errors.New("unused") }

func (c *jConn) QueryContext(ctx context.Context, query string, args []driver.NamedValue) (driver.Rows, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	jMock.mu.Lock()
	defer jMock.mu.Unlock()
	q := strings.ToLower(query)

	if strings.Contains(q, "from users") && len(args) == 1 {
		id, _ := args[0].Value.(int64)
		name, ok := jMock.users[id]
		jMock.openRows++
		if !ok {
			return &jRows{cols: []string{"name"}, data: nil}, nil
		}
		return &jRows{cols: []string{"name"}, data: [][]driver.Value{{name}}}, nil
	}

	if strings.Contains(q, "from accounts") {
		jMock.openRows++
		data := make([][]driver.Value, 0, len(jMock.balances))
		for _, b := range jMock.balances {
			data = append(data, []driver.Value{b})
		}
		return &jRows{cols: []string{"balance"}, data: data, rowsErr: jMock.rowsErr}, nil
	}

	return nil, errors.New("unexpected query: " + query)
}

type jRows struct {
	cols    []string
	data    [][]driver.Value
	idx     int
	closed  bool
	rowsErr error
}

func (r *jRows) Columns() []string { return r.cols }
func (r *jRows) Close() error {
	if !r.closed {
		r.closed = true
		jMock.mu.Lock()
		jMock.openRows--
		jMock.mu.Unlock()
	}
	return nil
}
func (r *jRows) Next(dest []driver.Value) error {
	if r.idx >= len(r.data) {
		if r.rowsErr != nil {
			return r.rowsErr
		}
		return io.EOF
	}
	copy(dest, r.data[r.idx])
	r.idx++
	return nil
}
`;

export const goWarmupTasks: CourseTask[] = [
  // ================= MODULE 1 (map / for / if-else) =================
  {
    id: "m1-st-word-counter",
    courseId: "go-backend",
    moduleSlug: "core-flow-maps",
    order: 0,
    title: "Счётчик слов и поиск лидера (map + for)",
    subtitle: "Спокойная разминка: посчитай частоты слов в слайсе и найди самое популярное",
    difficulty: "student",
    xp: 60,
    estimatedMinutes: 7,
    levelBadge: "Студент · map",
    tags: ["map", "for", "if", "warmup"],
    kind: "go-test",
    scenario:
      "Разминочная задача на уверенное владение `map` и `for`: в функцию приходит слайс слов `[]string`. Посчитай, сколько раз встречается каждое непустое слово, и найди слово-лидер с наибольшим числом повторений (если при равном счёте есть несколько слов — выбери меньшее по алфавиту, чтобы результат был однозначным).",
    requirements: [
      "`WordStats(words []string) (counts map[string]int, topWord string)`.",
      "Игнорируй пустые строки `\"\"`.",
      "Верни не-nil мапу `counts` с частотой каждого слова.",
      "`topWord` — слово с максимальным счётчиком; при равенстве частот выбери лексикографически меньшее (`w < topWord`). Если валидных слов нет — `topWord == \"\"`.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package wordstats

func WordStats(words []string) (map[string]int, string) {
	counts := make(map[string]int)
	topWord := ""

	// TODO: 1) посчитай непустые слова в counts
	// TODO: 2) найди topWord (макс. частота; при равенстве меньшее по алфавиту)
	return counts, topWord
}
`,
    goTestCode: `package wordstats

import (
	"reflect"
	"testing"
)

func TestWordStats(t *testing.T) {
	counts, top := WordStats([]string{"go", "sql", "", "go", "grpc", "sql", "go"})
	want := map[string]int{"go": 3, "sql": 2, "grpc": 1}
	if !reflect.DeepEqual(counts, want) {
		t.Fatalf("counts = %v, want %v", counts, want)
	}
	if top != "go" {
		t.Fatalf("topWord = %q, want %q", top, "go")
	}

	// Равенство частот -> алфавитный порядок ("alpha" < "beta")
	_, topTie := WordStats([]string{"beta", "alpha", "beta", "alpha"})
	if topTie != "alpha" {
		t.Fatalf("tie topWord = %q, want %q", topTie, "alpha")
	}

	// Пустой слайс
	emptyMap, emptyTop := WordStats(nil)
	if emptyMap == nil || len(emptyMap) != 0 || emptyTop != "" {
		t.Fatalf("empty input = (%v, %q), want empty map and empty string", emptyMap, emptyTop)
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Подсчёт в первом цикле",
        content: "Пройди `for _, w := range words`: если `w == \"\"`, делай `continue`, иначе `counts[w]++`.",
      },
      {
        level: 2,
        title: "Поиск лидера во втором цикле",
        content:
          "Заведи `maxCount := 0`. В `for w, c := range counts` обновляй `topWord`, если `c > maxCount || (c == maxCount && (topWord == \"\" || w < topWord))`.",
      },
      {
        level: 3,
        title: "Код второго цикла",
        content: "Сверь условие тай-брейка при равенстве частот:",
        codeSnippet: `maxCount := 0
for w, c := range counts {
	if c > maxCount || (c == maxCount && (topWord == "" || w < topWord)) {
		maxCount = c
		topWord = w
	}
}`,
      },
    ],
    solutionCode: `package wordstats

func WordStats(words []string) (map[string]int, string) {
	counts := make(map[string]int, len(words))
	for _, w := range words {
		if w == "" {
			continue
		}
		counts[w]++
	}

	topWord := ""
	maxCount := 0
	for w, c := range counts {
		if c > maxCount || (c == maxCount && (topWord == "" || w < topWord)) {
			maxCount = c
			topWord = w
		}
	}
	return counts, topWord
}
`,
    solutionExplanation:
      "Два чистых прохода и лексикографический тай-брейк гарантируют детерминированный ответ независимо от случайного порядка итерации `map`.",
  },
  {
    id: "m1-st-delivery-calc",
    courseId: "go-backend",
    moduleSlug: "core-flow-maps",
    order: 0,
    title: "Калькулятор доставки (if / else / guard clauses)",
    subtitle: "Отрабатываем плоские условия без пирамид else и аккуратную валидацию входа",
    difficulty: "student",
    xp: 60,
    estimatedMinutes: 6,
    levelBadge: "Студент · if/else",
    tags: ["if-else", "switch", "guard-clauses", "warmup"],
    kind: "go-test",
    scenario:
      "Интернет-магазину нужна чистая функция расчёта стоимости доставки `DeliveryCost(weightKg float64, isExpress bool, isVIP bool) (int, error)`. Напиши её без глубокой вложенности `if/else`.",
    requirements: [
      "Если `weightKg <= 0` или `weightKg > 50` — верни `(0, ErrInvalidWeight)`.",
      "Если `isVIP && !isExpress` — доставка бесплатная (`0, nil`).",
      "Базовая цена по весу: до `1` кг включительно → `200`; свыше `1` до `5` кг включительно → `400`; свыше `5` до `20` кг включительно → `800`; свыше `20` кг → `1500`.",
      "Если `isExpress == true` — к базовой цене прибавляется `500` (даже для VIP, но для VIP экспресс-доплата равна `300`, а базовая часть — `0`!).",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package delivery

import "errors"

var ErrInvalidWeight = errors.New("weight must be in (0, 50]")

func DeliveryCost(weightKg float64, isExpress bool, isVIP bool) (int, error) {
	// TODO: валидация веса -> ветка VIP -> расчёт базовой цены + express
	return 0, nil
}
`,
    goTestCode: `package delivery

import (
	"errors"
	"testing"
)

func TestDeliveryCost(t *testing.T) {
	tests := []struct {
		name    string
		w       float64
		express bool
		vip     bool
		want    int
		wantErr bool
	}{
		{"zero weight", 0, false, false, 0, true},
		{"too heavy", 51, false, false, 0, true},
		{"light standard", 0.5, false, false, 200, false},
		{"medium express", 5, true, false, 900, false},
		{"heavy standard", 12, false, false, 800, false},
		{"ultra heavy express", 30, true, false, 2000, false},
		{"vip standard free", 15, false, true, 0, false},
		{"vip express only 300", 15, true, true, 300, false},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, err := DeliveryCost(tc.w, tc.express, tc.vip)
			if tc.wantErr {
				if !errors.Is(err, ErrInvalidWeight) {
					t.Fatalf("expected ErrInvalidWeight, got %v", err)
				}
				return
			}
			if err != nil || got != tc.want {
				t.Fatalf("DeliveryCost(%v, %v, %v) = (%d, %v), want (%d, nil)", tc.w, tc.express, tc.vip, got, err, tc.want)
			}
		})
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Guard clauses сверху",
        content:
          "1) `if weightKg <= 0 || weightKg > 50 { return 0, ErrInvalidWeight }`\n2) `if isVIP { if isExpress { return 300, nil }; return 0, nil }` — сразу отсекаем VIP-кейсы!",
      },
      {
        level: 2,
        title: "Tagless switch для диапазонов веса",
        content:
          "`switch { case weightKg <= 1: base = 200 case weightKg <= 5: base = 400 case weightKg <= 20: base = 800 default: base = 1500 }`.",
      },
      {
        level: 3,
        title: "Экспресс-надбавка",
        content: "В конце: `if isExpress { base += 500 }; return base, nil`.",
      },
    ],
    solutionCode: `package delivery

import "errors"

var ErrInvalidWeight = errors.New("weight must be in (0, 50]")

func DeliveryCost(weightKg float64, isExpress bool, isVIP bool) (int, error) {
	if weightKg <= 0 || weightKg > 50 {
		return 0, ErrInvalidWeight
	}
	if isVIP {
		if isExpress {
			return 300, nil
		}
		return 0, nil
	}

	var base int
	switch {
	case weightKg <= 1:
		base = 200
	case weightKg <= 5:
		base = 400
	case weightKg <= 20:
		base = 800
	default:
		base = 1500
	}

	if isExpress {
		base += 500
	}
	return base, nil
}
`,
    solutionExplanation:
      "Ранние возвраты (guard clauses) + tagless `switch` делают тарифную логику плоской, читаемой и без единого `else`.",
  },
  {
    id: "m1-jr-group-users-city",
    courseId: "go-backend",
    moduleSlug: "core-flow-maps",
    order: 0,
    title: "Группировка активных юзеров по городам",
    subtitle: "map[string][]string, фильтрация заблокированных и нормализация строк",
    difficulty: "junior",
    xp: 80,
    estimatedMinutes: 9,
    levelBadge: "Junior · map[K][]V",
    tags: ["map", "slices", "for", "grouping"],
    kind: "go-test",
    scenario:
      "Очень частая бэкенд-задача: из БД пришёл список пользователей `[]User`. Нужно сгруппировать имена активных пользователей по их городу в `map[string][]string`, пропустив заблокированных (`Active == false`) и пользователей с пустым городом, а внутри каждого города отсортировать имена по алфавиту.",
    requirements: [
      "Пропусти юзеров с `!u.Active`, пустым `strings.TrimSpace(u.City)` или пустым `u.Name`.",
      "Ключ мапы — `strings.TrimSpace(u.City)`.",
      "В каждом городе имена должны быть отсортированы по алфавиту (`slices.Sort`).",
      "На пустом входе верни не-nil пустую мапу `map[string][]string{}`.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package citygroup

import (
	"slices"
	"strings"
)

type User struct {
	Name   string
	City   string
	Active bool
}

func GroupActiveByCity(users []User) map[string][]string {
	_ = slices.Sort[[]string]
	_ = strings.TrimSpace
	res := make(map[string][]string)

	// TODO: отфильтруй, сгруппируй по городу и отсортируй имена внутри каждого города
	return res
}
`,
    goTestCode: `package citygroup

import (
	"reflect"
	"testing"
)

func TestGroupActiveByCity(t *testing.T) {
	in := []User{
		{Name: "Boris", City: "Moscow", Active: true},
		{Name: "Alice", City: " Moscow ", Active: true},
		{Name: "Banned", City: "Moscow", Active: false},
		{Name: "Daria", City: "Kazan", Active: true},
		{Name: "Ghost", City: "   ", Active: true},
	}

	got := GroupActiveByCity(in)
	want := map[string][]string{
		"Moscow": {"Alice", "Boris"},
		"Kazan":  {"Daria"},
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}
	if empty := GroupActiveByCity(nil); empty == nil || len(empty) != 0 {
		t.Fatalf("expected non-nil empty map, got %v", empty)
	}
}
`,
    hints: [
      {
        level: 1,
        title: "append в map[string][]string работает без make для каждого ключа!",
        content: "В Go `res[city] = append(res[city], name)` безопасно работает даже если ключа `city` ещё нет в `res` (`nil`-слайс автоматически аллоцируется).",
      },
      {
        level: 2,
        title: "Не забудь TrimSpace",
        content: "Очисти `city := strings.TrimSpace(u.City)` и `name := strings.TrimSpace(u.Name)` до проверки на пустоту.",
      },
      {
        level: 3,
        title: "Сортировка внутри каждого города",
        content: "После цикла группировки сделай `for _, names := range res { slices.Sort(names) }` — срез передаёт заголовок на тот же массив, поэтому сортировка применится на месте!",
      },
    ],
    solutionCode: `package citygroup

import (
	"slices"
	"strings"
)

type User struct {
	Name   string
	City   string
	Active bool
}

func GroupActiveByCity(users []User) map[string][]string {
	res := make(map[string][]string)

	for _, u := range users {
		if !u.Active {
			continue
		}
		city := strings.TrimSpace(u.City)
		name := strings.TrimSpace(u.Name)
		if city == "" || name == "" {
			continue
		}
		res[city] = append(res[city], name)
	}

	for _, names := range res {
		slices.Sort(names)
	}
	return res
}
`,
    solutionExplanation:
      "`res[city] = append(res[city], name)` — одна из самых удобных идиом Go, а `slices.Sort` сортирует подлежащий массив среза без повторной записи в мапу.",
  },
  {
    id: "m1-jrp-merge-inventory",
    courseId: "go-backend",
    moduleSlug: "core-flow-maps",
    order: 0,
    title: "Слияние инвентаря: Merge двух map без мутации",
    subtitle: "Объедини два словаря, не испортив исходные map и не упав на nil",
    difficulty: "junior-plus",
    xp: 100,
    estimatedMinutes: 10,
    levelBadge: "Junior+ · map",
    tags: ["map", "immutability", "nil-safe", "delete"],
    kind: "go-test",
    scenario:
      "Два склада объединяют остатки (`base` и `delta`, причём в `delta` могут быть и списания с отрицательными числами!). Верни **новую** мапу `merged`: исходные `base` и `delta` нельзя мутировать! Если после сложения остаток товара стал `<= 0`, этого товара НЕ должно быть в итоговой мапе.",
    requirements: [
      "Функция `MergeStock(base, delta map[string]int) map[string]int` не должна изменять `base` и `delta`.",
      "Должна корректно работать, если `base == nil` и/или `delta == nil`.",
      "Для каждого товара складывай значения из `base` и `delta`. Если итог `<= 0` — удали/не добавляй ключ в результат.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package stock

func MergeStock(base, delta map[string]int) map[string]int {
	// TODO: создай новую map, скопируй base, примени delta, убери позиции <= 0
	return nil
}
`,
    goTestCode: `package stock

import (
	"reflect"
	"testing"
)

func TestMergeStock(t *testing.T) {
	base := map[string]int{"apple": 10, "banana": 3, "zero": 0}
	delta := map[string]int{"apple": 5, "banana": -5, "orange": 4, "bad": -2}

	got := MergeStock(base, delta)
	want := map[string]int{"apple": 15, "orange": 4}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}

	// Убедимся, что исходные мапы не мутировались!
	if base["apple"] != 10 || base["banana"] != 3 {
		t.Fatalf("base map was mutated: %v", base)
	}
	if delta["apple"] != 5 {
		t.Fatalf("delta map was mutated: %v", delta)
	}

	// Nil-safe
	if res := MergeStock(nil, nil); res == nil || len(res) != 0 {
		t.Fatalf("nil inputs gave %v, want empty non-nil map", res)
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Сначала создай новый словарь",
        content: "`out := make(map[string]int, len(base)+len(delta))` — в Go `len(nil)` безопасно возвращает `0`!",
      },
      {
        level: 2,
        title: "Скопируй base и прибавь delta",
        content: "Пройди по `base` (`out[k] = v`), затем по `delta` (`out[k] += v`). Итерация по `nil`-мапе в Go просто делает 0 шагов!",
      },
      {
        level: 3,
        title: "Очистка позиций <= 0",
        content: "Пройди `for k, v := range out { if v <= 0 { delete(out, k) } }`.",
      },
    ],
    solutionCode: `package stock

func MergeStock(base, delta map[string]int) map[string]int {
	out := make(map[string]int, len(base)+len(delta))
	for k, v := range base {
		out[k] = v
	}
	for k, v := range delta {
		out[k] += v
	}
	for k, v := range out {
		if v <= 0 {
			delete(out, k)
		}
	}
	return out
}
`,
    solutionExplanation:
      "Поскольку в Go чтение, `len()` и `range` по `nil`-мапе полностью безопасны, решение получается коротким, чистым и не портит входные словари.",
  },

  // ================= MODULE 2 (PostgreSQL) =================
  {
    id: "m2-st-dsn-builder",
    courseId: "go-backend",
    moduleSlug: "postgres-levels",
    order: 0,
    title: "[PG Старт] Валидация конфига и сборка Postgres DSN",
    subtitle: "Разминка перед подключением к БД: собери правильный URL postgres:// с url.QueryEscape",
    difficulty: "student",
    xp: 70,
    estimatedMinutes: 8,
    levelBadge: "Студент · PG DSN",
    tags: ["postgres", "dsn", "config", "validation"],
    kind: "go-test",
    scenario:
      "Прежде чем открывать пул к PostgreSQL, сервис собирает строку подключения (DSN) из конфига окружения. Но если в пароле есть спецсимволы (`@`, `:`, `/`), простая склейка `fmt.Sprintf` сломает URL! Реализуй `BuildDSN(cfg PGConfig) (string, error)` через стандартный `net/url`.",
    requirements: [
      "Проверь обязательные поля: если пустой `Host`, `User` или `DBName` — верни ошибку.",
      "Если `Port <= 0` — подставь стандартный порт Postgres `5432`.",
      "Если `SSLMode == \"\"` — подставь `\"disable\"`.",
      "Собери валидный URL с помощью `url.URL` (`Scheme: \"postgres\"`, `User: url.UserPassword(cfg.User, cfg.Password)`, `Host: fmt.Sprintf(\"%s:%d\", cfg.Host, port)`, `Path: cfg.DBName`, query `sslmode=...`).",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package pgdsn

import (
	"errors"
	"fmt"
	"net/url"
)

type PGConfig struct {
	Host     string
	Port     int
	User     string
	Password string
	DBName   string
	SSLMode  string
}

func BuildDSN(cfg PGConfig) (string, error) {
	_ = errors.New
	_ = fmt.Sprintf
	_ = url.UserPassword
	// TODO: проверь обязательные поля, дефолты Port=5432 и SSLMode="disable", собери url.URL
	return "", nil
}
`,
    goTestCode: `package pgdsn

import (
	"strings"
	"testing"
)

func TestBuildDSN(t *testing.T) {
	dsn, err := BuildDSN(PGConfig{
		Host:     "localhost",
		User:     "app",
		Password: "p@ss/word:1",
		DBName:   "billing",
	})
	if err != nil {
		t.Fatalf("BuildDSN failed: %v", err)
	}
	want := "postgres://app:p%40ss%2Fword%3A1@localhost:5432/billing?sslmode=disable"
	if dsn != want {
		t.Fatalf("got %q, want %q", dsn, want)
	}

	dsnTLS, err := BuildDSN(PGConfig{
		Host:    "db.internal",
		Port:    6432,
		User:    "svc",
		DBName:  "prod",
		SSLMode: "require",
	})
	if err != nil || !strings.Contains(dsnTLS, "db.internal:6432/prod?sslmode=require") {
		t.Fatalf("unexpected TLS DSN: %q, err=%v", dsnTLS, err)
	}

	if _, err := BuildDSN(PGConfig{Host: "", User: "app", DBName: "db"}); err == nil {
		t.Fatal("expected error for empty host")
	}
	if _, err := BuildDSN(PGConfig{Host: "localhost", User: "", DBName: "db"}); err == nil {
		t.Fatal("expected error for empty user")
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Дефолтные значения",
        content: "Если `cfg.Port <= 0`, используй `5432`. Если `cfg.SSLMode == \"\"`, используй `\"disable\"`.",
      },
      {
        level: 2,
        title: "Сборка через url.URL",
        content:
          "Заполни `u := url.URL{Scheme: \"postgres\", User: url.UserPassword(cfg.User, cfg.Password), Host: fmt.Sprintf(\"%s:%d\", cfg.Host, port), Path: cfg.DBName}`.",
      },
      {
        level: 3,
        title: "Query-параметр sslmode",
        content: "`q := url.Values{}; q.Set(\"sslmode\", sslMode); u.RawQuery = q.Encode(); return u.String(), nil`.",
      },
    ],
    solutionCode: `package pgdsn

import (
	"errors"
	"fmt"
	"net/url"
)

type PGConfig struct {
	Host     string
	Port     int
	User     string
	Password string
	DBName   string
	SSLMode  string
}

func BuildDSN(cfg PGConfig) (string, error) {
	if cfg.Host == "" || cfg.User == "" || cfg.DBName == "" {
		return "", errors.New("host, user and dbname are required")
	}
	port := cfg.Port
	if port <= 0 {
		port = 5432
	}
	sslMode := cfg.SSLMode
	if sslMode == "" {
		sslMode = "disable"
	}

	q := url.Values{}
	q.Set("sslmode", sslMode)

	u := url.URL{
		Scheme:   "postgres",
		User:     url.UserPassword(cfg.User, cfg.Password),
		Host:     fmt.Sprintf("%s:%d", cfg.Host, port),
		Path:     cfg.DBName,
		RawQuery: q.Encode(),
	}
	return u.String(), nil
}
`,
    solutionExplanation:
      "`url.UserPassword` автоматически экранирует опасные символы `@`, `/`, `:` в пароле, чтобы драйвер Postgres корректно распарсил DSN.",
  },
  {
    id: "m2-jr-simple-queryrow",
    courseId: "go-backend",
    moduleSlug: "postgres-levels",
    order: 0,
    title: "[PG Level 1] Первый запрос QueryRowContext + sql.ErrNoRows",
    subtitle: "Спокойный старт с database/sql: достань имя пользователя по ID и обработай отсутствие строки",
    difficulty: "junior",
    xp: 90,
    estimatedMinutes: 9,
    levelBadge: "Junior · PG L1",
    tags: ["postgres", "database/sql", "QueryRowContext", "ErrNoRows"],
    kind: "go-test",
    scenario:
      "Первый шаг работы с реальным `*sql.DB` (в тестах крутится локальный mock-драйвер Postgres `\"mockpg_jr\"`): напиши функцию `FindUserName(ctx, db, id)`, которая выполняет `SELECT name FROM users WHERE id = $1`. Если пользователь найден — верни `(name, true, nil)`. Если его нет (`sql.ErrNoRows`) — верни `(\"\", false, nil)` (отсутствие записи — не ошибка БД!).",
    requirements: [
      "Выполни `db.QueryRowContext(ctx, \"SELECT name FROM users WHERE id = $1\", id).Scan(&name)`.",
      "Если `errors.Is(err, sql.ErrNoRows)` → верни `(\"\", false, nil)`.",
      "Если другая ошибка (например, отменён `ctx`) → верни `(\"\", false, err)`.",
      "Если всё ок → верни `(name, true, nil)`.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package pgjunior

import (
	"context"
	"database/sql"
	"errors"
)

func FindUserName(ctx context.Context, db *sql.DB, id int64) (string, bool, error) {
	_ = errors.Is
	// TODO: QueryRowContext + Scan(&name) + обработка sql.ErrNoRows
	return "", false, errors.New("not implemented")
}
`,
    goSupportCode: simplePgMockDriver,
    goTestCode: `package pgjunior

import (
	"context"
	"database/sql"
	"errors"
	"testing"
)

func TestFindUserName(t *testing.T) {
	resetJMock(map[int64]string{1: "Алиса", 2: "Борис"}, nil)
	db, err := sql.Open("mockpg_jr", "dsn")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()

	name, found, err := FindUserName(context.Background(), db, 1)
	if err != nil || !found || name != "Алиса" {
		t.Fatalf("FindUserName(1) = (%q, %v, %v), want (Алиса, true, nil)", name, found, err)
	}

	name2, found2, err2 := FindUserName(context.Background(), db, 999)
	if err2 != nil || found2 || name2 != "" {
		t.Fatalf("FindUserName(999) = (%q, %v, %v), want empty & false", name2, found2, err2)
	}

	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, _, err := FindUserName(ctx, db, 1); !errors.Is(err, context.Canceled) {
		t.Fatalf("expected context.Canceled, got %v", err)
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Как работает QueryRowContext",
        content: "`var name string; err := db.QueryRowContext(ctx, \"SELECT name FROM users WHERE id = $1\", id).Scan(&name)`.",
      },
      {
        level: 2,
        title: "Разделяем ErrNoRows и реальную ошибку",
        content: "`if errors.Is(err, sql.ErrNoRows) { return \"\", false, nil }` — затем `if err != nil { return \"\", false, err }`.",
      },
      {
        level: 3,
        title: "Успешный возврат",
        content: "`return name, true, nil`.",
      },
    ],
    solutionCode: `package pgjunior

import (
	"context"
	"database/sql"
	"errors"
)

func FindUserName(ctx context.Context, db *sql.DB, id int64) (string, bool, error) {
	var name string
	err := db.QueryRowContext(ctx, "SELECT name FROM users WHERE id = $1", id).Scan(&name)
	if errors.Is(err, sql.ErrNoRows) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	return name, true, nil
}
`,
    solutionExplanation:
      "Возврат `(value, found, err)` через `errors.Is(err, sql.ErrNoRows)` — самый чистый способ отделить «не найдено» от падения БД.",
  },
  {
    id: "m2-jrp-sum-rows",
    courseId: "go-backend",
    moduleSlug: "postgres-levels",
    order: 0,
    title: "[PG Level 1] Обход rows.Next() + defer rows.Close() + rows.Err()",
    subtitle: "Закрепляем золотой паттерн чтения нескольких строк из database/sql без утечки коннекта",
    difficulty: "junior-plus",
    xp: 110,
    estimatedMinutes: 10,
    levelBadge: "Junior+ · PG L1",
    tags: ["postgres", "database/sql", "rows.Next", "rows.Close"],
    kind: "go-test",
    scenario:
      "Нужно прочитать все балансы из таблицы `accounts` (`SELECT balance FROM accounts`) и вернуть их сумму. Тесты проверят 3 обязательные вещи: 1) правильную сумму; 2) что ты не забыл `defer rows.Close()` (иначе утечёт коннект!); 3) что ты проверил `rows.Err()` после цикла!",
    requirements: [
      "Выполни `rows, err := db.QueryContext(ctx, \"SELECT balance FROM accounts\")`.",
      "Сразу после проверки `err != nil` поставь `defer rows.Close()`.",
      "В цикле `for rows.Next()` сканируй `var bal int64` и прибавляй к `total`.",
      "После цикла проверь `if err := rows.Err(); err != nil { return 0, err }`.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package pgjunior

import (
	"context"
	"database/sql"
	"errors"
)

func SumAllBalances(ctx context.Context, db *sql.DB) (int64, error) {
	// TODO: QueryContext -> defer rows.Close() -> for rows.Next() -> rows.Err()
	return 0, errors.New("not implemented")
}
`,
    goSupportCode: simplePgMockDriver,
    goTestCode: `package pgjunior

import (
	"context"
	"database/sql"
	"errors"
	"testing"
)

func TestSumAllBalances(t *testing.T) {
	resetJMock(nil, []int64{1000, 2500, 500})
	db, _ := sql.Open("mockpg_jr", "dsn")
	defer db.Close()

	sum, err := SumAllBalances(context.Background(), db)
	if err != nil || sum != 4000 {
		t.Fatalf("SumAllBalances = (%d, %v), want (4000, nil)", sum, err)
	}
	if jMock.openRows != 0 {
		t.Fatalf("утечка rows! openRows = %d (добавь defer rows.Close())", jMock.openRows)
	}

	jMock.rowsErr = errors.New("network cut mid-stream")
	if _, err := SumAllBalances(context.Background(), db); err == nil {
		t.Fatal("пропущена ошибка rows.Err()!")
	}
}
`,
    hints: [
      {
        level: 1,
        title: "defer rows.Close()",
        content: "Сразу после `if err != nil { return 0, err }` напиши `defer rows.Close()`.",
      },
      {
        level: 2,
        title: "Сканирование в цикле",
        content: "`for rows.Next() { var b int64; if err := rows.Scan(&b); err != nil { return 0, err }; total += b }`.",
      },
      {
        level: 3,
        title: "rows.Err()",
        content: "Перед финальным `return total, nil` добавь `if err := rows.Err(); err != nil { return 0, err }`.",
      },
    ],
    solutionCode: `package pgjunior

import (
	"context"
	"database/sql"
)

func SumAllBalances(ctx context.Context, db *sql.DB) (int64, error) {
	rows, err := db.QueryContext(ctx, "SELECT balance FROM accounts")
	if err != nil {
		return 0, err
	}
	defer rows.Close()

	var total int64
	for rows.Next() {
		var b int64
		if err := rows.Scan(&b); err != nil {
			return 0, err
		}
		total += b
	}
	if err := rows.Err(); err != nil {
		return 0, err
	}
	return total, nil
}
`,
    solutionExplanation:
      "Этот короткий скелет (`QueryContext → defer rows.Close() → rows.Next() → rows.Err()`) — мышечная память любого Go-бэкендера.",
  },

  // ================= MODULE 3 (HTTP) =================
  {
    id: "m3-st-health-greet",
    courseId: "go-backend",
    moduleSlug: "http-production",
    order: 0,
    title: "Первые HTTP-роуты: /health и /greet?name=...",
    subtitle: "Спокойный старт с net/http: http.NewServeMux, query-параметры и JSON-ответ",
    difficulty: "student",
    xp: 70,
    estimatedMinutes: 8,
    levelBadge: "Студент · HTTP",
    tags: ["net/http", "ServeMux", "query-params", "json"],
    kind: "go-test",
    scenario:
      "Подними минимальный HTTP-роутер на `http.NewServeMux()` с двумя ручками: 1) `GET /health` возвращает `200 OK`, `Content-Type: application/json` и тело `{\"status\":\"ok\"}`; 2) `GET /greet` читает query-параметр `name` (`r.URL.Query().Get(\"name\")`) и отвечает текстом `Hello, <name>!` (если `name` пустой — `Hello, Guest!`).",
    requirements: [
      "`GET /health` → `200`, `Content-Type: application/json`, JSON с `{\"status\":\"ok\"}`.",
      "`GET /greet?name=Gopher` → `200`, тело `Hello, Gopher!`.",
      "`GET /greet` (без `name` или с пробелами) → `200`, тело `Hello, Guest!`.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package basichttp

import (
	"net/http"
	"strings"
)

func NewBasicMux() http.Handler {
	_ = strings.TrimSpace
	mux := http.NewServeMux()
	// TODO: зарегистрируй "GET /health" и "GET /greet"
	return mux
}
`,
    goTestCode: `package basichttp

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestBasicMux(t *testing.T) {
	h := NewBasicMux()

	// 1. /health
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/health", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("/health status = %d, want 200", rec.Code)
	}
	var body map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil || body["status"] != "ok" {
		t.Fatalf("/health body = %q, want status=ok JSON", rec.Body.String())
	}

	// 2. /greet?name=Go
	rec2 := httptest.NewRecorder()
	h.ServeHTTP(rec2, httptest.NewRequest(http.MethodGet, "/greet?name=Go", nil))
	if rec2.Code != http.StatusOK || rec2.Body.String() != "Hello, Go!" {
		t.Fatalf("/greet?name=Go = (%d, %q), want (200, Hello, Go!)", rec2.Code, rec2.Body.String())
	}

	// 3. /greet default
	rec3 := httptest.NewRecorder()
	h.ServeHTTP(rec3, httptest.NewRequest(http.MethodGet, "/greet", nil))
	if rec3.Body.String() != "Hello, Guest!" {
		t.Fatalf("/greet = %q, want Hello, Guest!", rec3.Body.String())
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Чтение query-параметра",
        content: "`name := strings.TrimSpace(r.URL.Query().Get(\"name\"))`; если `name == \"\"` → `name = \"Guest\"`.",
      },
      {
        level: 2,
        title: "JSON в /health",
        content: "`w.Header().Set(\"Content-Type\", \"application/json\"); _, _ = w.Write([]byte(`{\"status\":\"ok\"}`))`.",
      },
      {
        level: 3,
        title: "Ответ /greet",
        content: "`_, _ = w.Write([]byte(\"Hello, \" + name + \"!\"))`.",
      },
    ],
    solutionCode: `package basichttp

import (
	"net/http"
	"strings"
)

func NewBasicMux() http.Handler {
	mux := http.NewServeMux()

	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(\`{"status":"ok"}\`))
	})

	mux.HandleFunc("GET /greet", func(w http.ResponseWriter, r *http.Request) {
		name := strings.TrimSpace(r.URL.Query().Get("name"))
		if name == "" {
			name = "Guest"
		}
		_, _ = w.Write([]byte("Hello, " + name + "!"))
	})

	return mux
}
`,
    solutionExplanation:
      "Две базовые ручки на `http.NewServeMux` — с них начинается любой Go-микросервис.",
  },
  {
    id: "m3-jr-json-sum",
    courseId: "go-backend",
    moduleSlug: "http-production",
    order: 0,
    title: "JSON API: POST /api/sum с обработкой битого JSON",
    subtitle: "Декодирование тела запроса в структуру, ответ JSON и статус 400 Bad Request",
    difficulty: "junior",
    xp: 90,
    estimatedMinutes: 10,
    levelBadge: "Junior · JSON API",
    tags: ["net/http", "encoding/json", "POST", "httptest"],
    kind: "go-test",
    scenario:
      "Напиши простой JSON-эндпоинт `POST /api/sum`, который принимает `{\"a\": 10, \"b\": 25}` и возвращает `200 OK` с `Content-Type: application/json` и телом `{\"sum\": 35}`. Если клиент прислал невалидный JSON — верни `400 Bad Request`.",
    requirements: [
      "Зарегистрируй `POST /api/sum` на `http.NewServeMux()`.",
      "Декодируй тело через `json.NewDecoder(r.Body).Decode(&req)`.",
      "При ошибке декодирования верни `http.StatusBadRequest` (`400`).",
      "При успехе выставь `Content-Type: application/json` и закодируй `SumResp{Sum: req.A + req.B}`.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package jsonsum

import (
	"encoding/json"
	"net/http"
)

type SumReq struct {
	A int \`json:"a"\`
	B int \`json:"b"\`
}

type SumResp struct {
	Sum int \`json:"sum"\`
}

func NewSumHandler() http.Handler {
	_ = json.NewDecoder
	mux := http.NewServeMux()
	// TODO: POST /api/sum
	return mux
}
`,
    goTestCode: `package jsonsum

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestSumHandler(t *testing.T) {
	h := NewSumHandler()

	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/sum", strings.NewReader(\`{"a":12,"b":30}\`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	var resp SumResp
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil || resp.Sum != 42 {
		t.Fatalf("body = %q, want sum=42", rec.Body.String())
	}

	recBad := httptest.NewRecorder()
	h.ServeHTTP(recBad, httptest.NewRequest(http.MethodPost, "/api/sum", strings.NewReader(\`{broken\`)))
	if recBad.Code != http.StatusBadRequest {
		t.Fatalf("broken json status = %d, want 400", recBad.Code)
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Декодирование тела",
        content: "`var req SumReq; if err := json.NewDecoder(r.Body).Decode(&req); err != nil { http.Error(w, \"bad json\", http.StatusBadRequest); return }`.",
      },
      {
        level: 2,
        title: "Кодирование ответа",
        content: "`w.Header().Set(\"Content-Type\", \"application/json\"); _ = json.NewEncoder(w).Encode(SumResp{Sum: req.A + req.B})`.",
      },
      {
        level: 3,
        title: "Проверка метода",
        content: "Запись `mux.HandleFunc(\"POST /api/sum\", ...)` в Go 1.22 автоматически вернёт `405 Method Not Allowed` на `GET`!",
      },
    ],
    solutionCode: `package jsonsum

import (
	"encoding/json"
	"net/http"
)

type SumReq struct {
	A int \`json:"a"\`
	B int \`json:"b"\`
}

type SumResp struct {
	Sum int \`json:"sum"\`
}

func NewSumHandler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("POST /api/sum", func(w http.ResponseWriter, r *http.Request) {
		var req SumReq
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, "invalid json", http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(SumResp{Sum: req.A + req.B})
	})
	return mux
}
`,
    solutionExplanation:
      "`json.NewDecoder` + `json.NewEncoder` работают потоково поверх `io.Reader`/`io.Writer` без лишнего чтения всего тела в `[]byte`.",
  },

  // ================= MODULE 4 (Protobuf) =================
  {
    id: "m4-st-first-proto",
    courseId: "go-backend",
    moduleSlug: "protobuf-contracts",
    order: 0,
    title: "Первый .proto файл: Профиль пользователя",
    subtitle: "Спокойный вход в Proto3: syntax, package, message User, repeated и один RPC",
    difficulty: "student",
    xp: 80,
    estimatedMinutes: 8,
    levelBadge: "Студент · Proto3",
    tags: ["protobuf", "proto3", "message", "service"],
    kind: "proto-check",
    scenario:
      "Разминаемся с синтаксисом Protocol Buffers! Опиши небольшой и понятный `user.proto`: `syntax = \"proto3\"`, `package user.v1`, сообщение `User` (поля `id`, `name`, `email`, `repeated string roles`) и сервис `UserService` с одним Unary RPC `GetUser`.",
    requirements: [
      "Укажи `syntax = \"proto3\";`, `package user.v1;` и `option go_package = ...;`.",
      "Опиши `message User` с полями `string id = 1;`, `string name = 2;`, `string email = 3;` и `repeated string roles = 4;`.",
      "Опиши `message GetUserRequest { string id = 1; }` и `message GetUserResponse { User user = 1; }`.",
      "Опиши `service UserService` с методом `rpc GetUser(GetUserRequest) returns (GetUserResponse);`.",
    ],
    entryFile: "user.proto",
    language: "protobuf",
    starterCode: `syntax = "proto3";

package user.v1;

// TODO: добавь option go_package

message User {
  string id = 1;
  // TODO: добавь name, email и repeated string roles
}

message GetUserRequest {
  string id = 1;
}

message GetUserResponse {
  User user = 1;
}

// TODO: добавь service UserService с rpc GetUser
`,
    staticChecks: [
      {
        id: "header",
        name: "syntax, package user.v1 и option go_package",
        description: "Шапка .proto оформлена корректно",
        mustMatch: [
          "syntax\\s*=\\s*\"proto3\"\\s*;",
          "package\\s+user\\.v1\\s*;",
          "option\\s+go_package\\s*=\\s*\"[^\"]+\"\\s*;",
        ],
        failureHint: "Добавь `option go_package = \"github.com/acme/user/gen/user/v1;userv1\";`",
      },
      {
        id: "user-fields",
        name: "Поля message User (id, name, email, repeated roles)",
        description: "Все 4 поля пользователя присутствуют",
        mustMatch: [
          "string\\s+id\\s*=\\s*1\\s*;",
          "string\\s+name\\s*=\\s*2\\s*;",
          "string\\s+email\\s*=\\s*3\\s*;",
          "repeated\\s+string\\s+roles\\s*=\\s*4\\s*;",
        ],
        failureHint: "Проверь поля User: string id = 1; string name = 2; string email = 3; repeated string roles = 4;",
      },
      {
        id: "user-service",
        name: "service UserService с rpc GetUser",
        description: "Объявлен Unary RPC метод GetUser",
        mustMatch: [
          "service\\s+UserService\\s*\\{",
          "rpc\\s+GetUser\\s*\\(\\s*GetUserRequest\\s*\\)\\s*returns\\s*\\(\\s*GetUserResponse\\s*\\)\\s*;",
        ],
        failureHint: "Добавь `service UserService { rpc GetUser(GetUserRequest) returns (GetUserResponse); }`",
      },
    ],
    hints: [
      {
        level: 1,
        title: "go_package",
        content: "Добавь `option go_package = \"github.com/acme/user/gen/user/v1;userv1\";`.",
      },
      {
        level: 2,
        title: "Списки в Proto3",
        content: "Слайс строк в `.proto` объявляется словом `repeated`: `repeated string roles = 4;`.",
      },
      {
        level: 3,
        title: "Блок service",
        content: "`service UserService { rpc GetUser(GetUserRequest) returns (GetUserResponse); }`.",
      },
    ],
    solutionCode: `syntax = "proto3";

package user.v1;

option go_package = "github.com/acme/user/gen/user/v1;userv1";

message User {
  string id = 1;
  string name = 2;
  string email = 3;
  repeated string roles = 4;
}

message GetUserRequest {
  string id = 1;
}

message GetUserResponse {
  User user = 1;
}

service UserService {
  rpc GetUser(GetUserRequest) returns (GetUserResponse);
}
`,
    solutionExplanation:
      "Базовая структура любого `.proto`-файла: версия `proto3`, версионированный пакет, `go_package`, сообщения и `service`.",
  },

  // ================= MODULE 5 (gRPC) =================
  {
    id: "m5-jr-first-grpc-handler",
    courseId: "go-backend",
    moduleSlug: "grpc-services",
    order: 0,
    title: "Первый gRPC-хендлер с status.Error (InvalidArgument & NotFound)",
    subtitle: "Спокойное знакомство с google.golang.org/grpc/codes и status на in-memory сервисе",
    difficulty: "junior",
    xp: 100,
    estimatedMinutes: 10,
    levelBadge: "Junior · gRPC",
    tags: ["grpc", "codes", "status", "map"],
    kind: "go-test",
    scenario:
      "Осваиваем gRPC-статусы на простом сервисе `ProfileServer` с in-memory картой пользователей: реализуй метод `GetUser(ctx, req)`, который проверяет пустой `ID` (`codes.InvalidArgument`), ищет пользователя в `s.users` (если нет — `codes.NotFound`), и возвращает `UserResp`.",
    requirements: [
      "Если `req.ID == \"\"` — верни `status.Error(codes.InvalidArgument, \"id is required\")`.",
      "Если пользователя нет в `s.users` — верни `status.Errorf(codes.NotFound, \"user %s not found\", req.ID)`.",
      "Если найден — верни `UserResp{ID: req.ID, Name: name}, nil`.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package grpcjr

import (
	"context"

	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type GetUserReq struct {
	ID string
}

type UserResp struct {
	ID   string
	Name string
}

type ProfileServer struct {
	users map[string]string
}

func NewProfileServer(users map[string]string) *ProfileServer {
	return &ProfileServer{users: users}
}

func (s *ProfileServer) GetUser(ctx context.Context, req GetUserReq) (UserResp, error) {
	// TODO: проверь пустой req.ID -> проверь s.users через comma-ok -> верни ответ или status.Error
	return UserResp{}, status.Error(codes.Unimplemented, "not implemented")
}
`,
    goTestCode: `package grpcjr

import (
	"context"
	"testing"

	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

func TestProfileServer_GetUser(t *testing.T) {
	srv := NewProfileServer(map[string]string{"u1": "Алиса"})

	resp, err := srv.GetUser(context.Background(), GetUserReq{ID: "u1"})
	if err != nil || resp.Name != "Алиса" {
		t.Fatalf("GetUser(u1) = (%+v, %v), want Алиса", resp, err)
	}

	if _, err := srv.GetUser(context.Background(), GetUserReq{ID: ""}); status.Code(err) != codes.InvalidArgument {
		t.Fatalf("empty id code = %s, want InvalidArgument", status.Code(err))
	}

	if _, err := srv.GetUser(context.Background(), GetUserReq{ID: "missing"}); status.Code(err) != codes.NotFound {
		t.Fatalf("missing id code = %s, want NotFound", status.Code(err))
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Проверка входа",
        content: "`if req.ID == \"\" { return UserResp{}, status.Error(codes.InvalidArgument, \"id is required\") }`.",
      },
      {
        level: 2,
        title: "Поиск в map",
        content: "`name, ok := s.users[req.ID]; if !ok { return UserResp{}, status.Errorf(codes.NotFound, \"user %s not found\", req.ID) }`.",
      },
      {
        level: 3,
        title: "Возврат",
        content: "`return UserResp{ID: req.ID, Name: name}, nil`.",
      },
    ],
    solutionCode: `package grpcjr

import (
	"context"

	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type GetUserReq struct {
	ID string
}

type UserResp struct {
	ID   string
	Name string
}

type ProfileServer struct {
	users map[string]string
}

func NewProfileServer(users map[string]string) *ProfileServer {
	return &ProfileServer{users: users}
}

func (s *ProfileServer) GetUser(ctx context.Context, req GetUserReq) (UserResp, error) {
	if req.ID == "" {
		return UserResp{}, status.Error(codes.InvalidArgument, "id is required")
	}
	name, ok := s.users[req.ID]
	if !ok {
		return UserResp{}, status.Errorf(codes.NotFound, "user %s not found", req.ID)
	}
	return UserResp{ID: req.ID, Name: name}, nil
}
`,
    solutionExplanation:
      "В gRPC любая ошибка хендлера оформляется через `status.Error(codes.*, ...)`, чтобы клиент мог программно проверить `status.Code(err)`.",
  },
  {
    id: "m5-jrp-read-metadata",
    courseId: "go-backend",
    moduleSlug: "grpc-services",
    order: 0,
    title: "Чтение заголовков (Metadata) в gRPC-сервере",
    subtitle: "Достань x-request-id и x-tenant-id из metadata.FromIncomingContext(ctx)",
    difficulty: "junior-plus",
    xp: 110,
    estimatedMinutes: 10,
    levelBadge: "Junior+ · Metadata",
    tags: ["grpc", "metadata", "context"],
    kind: "go-test",
    scenario:
      "API-шлюз передаёт в gRPC-сервис метаданные `x-request-id` и `x-tenant-id`. Напиши хелпер `ExtractCallMeta(ctx context.Context) (reqID, tenantID string)`: если какого-то заголовка нет (или нет `metadata` вообще), подставь дефолты `\"unknown\"` и `\"default\"` соответственно.",
    requirements: [
      "Прочитай входящие метаданные через `md, ok := metadata.FromIncomingContext(ctx)`.",
      "Если `!ok` — сразу верни `(\"unknown\", \"default\")`.",
      "Извлеки `md.Get(\"x-request-id\")` и `md.Get(\"x-tenant-id\")` — если срез не пустой и первый элемент не пуст, используй его, иначе дефолт.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package grpcmd

import (
	"context"

	"google.golang.org/grpc/metadata"
)

func ExtractCallMeta(ctx context.Context) (reqID string, tenantID string) {
	_ = metadata.FromIncomingContext
	// TODO: прочитай x-request-id (дефолт "unknown") и x-tenant-id (дефолт "default")
	return "", ""
}
`,
    goTestCode: `package grpcmd

import (
	"context"
	"testing"

	"google.golang.org/grpc/metadata"
)

func TestExtractCallMeta(t *testing.T) {
	r, ten := ExtractCallMeta(context.Background())
	if r != "unknown" || ten != "default" {
		t.Fatalf("empty ctx = (%q, %q), want (unknown, default)", r, ten)
	}

	ctx := metadata.NewIncomingContext(
		context.Background(),
		metadata.Pairs("x-request-id", "req-42", "x-tenant-id", "acme"),
	)
	r2, ten2 := ExtractCallMeta(ctx)
	if r2 != "req-42" || ten2 != "acme" {
		t.Fatalf("full md = (%q, %q), want (req-42, acme)", r2, ten2)
	}

	ctxPart := metadata.NewIncomingContext(
		context.Background(),
		metadata.Pairs("x-request-id", "req-99"),
	)
	r3, ten3 := ExtractCallMeta(ctxPart)
	if r3 != "req-99" || ten3 != "default" {
		t.Fatalf("partial md = (%q, %q), want (req-99, default)", r3, ten3)
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Задай дефолты сразу",
        content: "Начни с `reqID, tenantID = \"unknown\", \"default\"` — тогда останется только перезаписать их, если они нашлись в `md`!",
      },
      {
        level: 2,
        title: "Чтение среза md.Get",
        content: "`if vals := md.Get(\"x-request-id\"); len(vals) > 0 && vals[0] != \"\" { reqID = vals[0] }`.",
      },
      {
        level: 3,
        title: "Аналогично для x-tenant-id",
        content: "Повтори ту же проверку для `md.Get(\"x-tenant-id\")`.",
      },
    ],
    solutionCode: `package grpcmd

import (
	"context"

	"google.golang.org/grpc/metadata"
)

func ExtractCallMeta(ctx context.Context) (reqID string, tenantID string) {
	reqID = "unknown"
	tenantID = "default"

	md, ok := metadata.FromIncomingContext(ctx)
	if !ok {
		return reqID, tenantID
	}
	if vals := md.Get("x-request-id"); len(vals) > 0 && vals[0] != "" {
		reqID = vals[0]
	}
	if vals := md.Get("x-tenant-id"); len(vals) > 0 && vals[0] != "" {
		tenantID = vals[0]
	}
	return reqID, tenantID
}
`,
    solutionExplanation:
      "`md.Get(...)` в gRPC возвращает `[]string` (как HTTP headers) и автоматически приводит ключ к нижнему регистру.",
  },
];
