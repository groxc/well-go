import type { CourseModule, CourseTask } from "@/types/course";

export const mod1Core: CourseModule = {
  slug: "core-flow-maps",
  order: 1,
  title: "map, for, if/else — Internals и Идиоматика",
  shortTitle: "map / for / if",
  subtitle: "То, на чём спотыкаются даже мидлы: бакеты map, семантика range, data races и чистый control flow",
  description:
    "Пропускаем синтаксис «для новичков» и сразу лезем под капот Go: как устроена hash table hmap/bmap, почему delete() не освобождает память, почему range по слайсу копирует структуры, как Go 1.22 изменил loop variables и как писать плоский, читаемый код без пирамид из if/else.",
  accent: "cyan",
  icon: "cpu",
  estimatedHours: "3–4 часа",
  skills: [
    "hmap / bmap & preallocation",
    "sync.RWMutex & concurrent maps",
    "for range value vs index",
    "labeled break / continue",
    "guard clauses & if init",
    "errors.Is / errors.As",
  ],
  theory: [
    {
      id: "map-internals",
      title: "map под капотом: hmap, бакеты, nil-map и утечка памяти при delete()",
      badge: "Internals",
      levelTag: "Deep Dive",
      summary:
        "В Go map — это указатель на структуру runtime.hmap. Понимание её устройства спасает от паник в продакшне, лишних аллокаций и тихих утечек RAM в долгоживущих кэшах.",
      paragraphs: [
        "Когда ты пишешь `var m map[string]int`, переменная равна `nil`. Читать из `nil`-мапы безопасно (`m[\"k\"]` вернёт `0, false`, `len(m) == 0`, `delete(nil, k)` — no-op), но любая запись `m[\"k\"] = 1` мгновенно роняет сервис с `panic: assignment to entry in nil map`.",
        "Внутри `hmap` хранит массив бакетов (`bmap`), каждый бакет вмещает до 8 пар ключ-значение и массив из 8 байтов `tophash` для быстрого сравнения хэшей. Когда средний коэффициент заполнения (load factor) превышает 6.5 (или растёт число overflow-бакетов), Go запускает инкрементальную эвакуацию: аллоцирует массив бакетов вдвое больше и постепенно переносит ключи при следующих записях. Именно поэтому в Go **нельзя взять адрес элемента map (`&m[k]`)** — при росте адрес в памяти изменится!",
        "Критическая ловушка продакшна: `delete(m, k)` и даже `clear(m)` **НИКОГДА не уменьшают число выделенных бакетов**! Если в кэше днём было 1 000 000 записей, а ночью осталось 100 — map всё равно держит память под миллион. Решение: периодически пересоздавать map (копируя живые ключи в новый `make(map[K]V, len(live))`) или использовать шардированный кэш.",
        "Если размер map известен хотя бы примерно — всегда передавай hint в `make(map[K]V, expectedSize)`: это сокращает число реаллокаций и эвакуаций бакетов в разы. И помни: порядок итерации `for k, v := range m` намеренно рандомизируется рантаймом Go на каждом проходе — никогда не полагайся на порядок ключей!",
      ],
      codeExample: {
        filename: "map_patterns.go",
        language: "go",
        code: `package main

import (
	"maps"
	"slices"
)

// 1. Preallocation + struct{} для множеств (0 байт на значение!)
func Deduplicate(ids []string) []string {
	seen := make(map[string]struct{}, len(ids))
	out := make([]string, 0, len(ids))
	for _, id := range ids {
		if _, exists := seen[id]; exists {
			continue
		}
		seen[id] = struct{}{}
		out = append(out, id)
	}
	return out
}

// 2. Компактизация map, чтобы вернуть память ОС после массовых delete()
func CompactMap[K comparable, V any](src map[K]V) map[K]V {
	dst := make(map[K]V, len(src))
	maps.Copy(dst, src)
	return dst
}

// 3. Детерминированный обход map (критично для тестов, хэшей и JSON)
func SortedKeys(m map[string]int) []string {
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	slices.Sort(keys)
	return keys
}`,
        caption: "Три идиоматичных паттерна: set на struct{}, компактизация map и детерминированный обход",
      },
      antiPattern: {
        title: "Конкурентная запись в map роняет процесс без права на recover()",
        badCode: `// ОПАСНО: concurrent map writes НЕ ловится через recover()!
var cache = map[string]string{}

func Set(k, v string) {
    cache[k] = v // fatal error: concurrent map writes -> crash!
}`,
        goodCode: `// БЕЗОПАСНО: sync.RWMutex (быстрые параллельные чтения, эксклюзивная запись)
type SafeCache struct {
    mu   sync.RWMutex
    data map[string]string
}

func (c *SafeCache) Get(k string) (string, bool) {
    c.mu.RLock()
    defer c.mu.RUnlock()
    v, ok := c.data[k]
    return v, ok
}`,
        explanation:
          "В отличие от обычной паники, `concurrent map read and map write` вызывает `runtime.throw` — это фатальный краш всего процесса, который невозможно поймать через `defer recover()`. Всегда проверяй код флагом `go test -race`.",
      },
      keyTakeaways: [
        "Для множеств (Set) используй `map[T]struct{}` — `unsafe.Sizeof(struct{}{}) == 0`.",
        "Вложенную map `map[string]map[string]int` нужно инициализировать на каждом уровне: проверяй `if m[a] == nil { m[a] = make(...) }`.",
        "Не можешь модифицировать поля структуры напрямую в `m[k].Count++` — либо храни указатель `map[K]*V`, либо прочитай → измени → запиши обратно.",
        "`sync.Map` быстрее `RWMutex + map` только в двух узких кейсах: write-once/read-many или когда горутины работают с непересекающимися ключами.",
      ],
    },
    {
      id: "for-loops-semantics",
      title: "for и range в продакшне: копии, Go 1.22, labels и производительность",
      badge: "Semantics",
      levelTag: "Production",
      summary:
        "В Go единственный оператор цикла — `for`. Но в нём скрыто несколько тонкостей: копирование элементов в range, поведение при мутации map во время обхода и управление вложенными циклами через метки.",
      paragraphs: [
        "Самый частый баг при работе со слайсами структур: `for _, item := range items { item.Price *= 0.9 }`. Здесь `item` — это **копия** элемента! Оригинальный слайс `items` вообще не меняется. Чтобы мутировать элемент на месте, итерируйся по индексу: `for i := range items { items[i].Price *= 0.9 }`.",
        "Начиная с **Go 1.22**, каждая итерация цикла `for` создаёт новую переменную цикла (раньше одна и та же переменная переиспользовалась, из-за чего замыкания в горутинах и `&v` ловили последний элемент!). Также в Go 1.22 появился `for i := range 10` — чистый цикл по целым числам.",
        "Что происходит, если модифицировать `map` прямо внутри `for k := range m`? Удаление ещё не посещённых ключей безопасно и гарантирует, что они не попадут в цикл. А вот **вставка новых ключей** во время итерации по `map` даёт недетерминированное поведение: новый ключ может как попасть в текущий цикл, так и быть пропущенным.",
        "Для выхода из вложенных циклов или из `select` внутри `for` используй **labeled `break` / `continue`**. Помни: обычный `break` внутри `select` выходит только из `select`, но НЕ из внешнего `for`!",
      ],
      codeExample: {
        filename: "for_patterns.go",
        language: "go",
        code: `package main

import "context"

// Labeled break для выхода из select внутри for
func ConsumeLoop(ctx context.Context, jobs <-chan int) int {
	processed := 0
loop:
	for {
		select {
		case <-ctx.Done():
			break loop // обычный break вышел бы только из select!
		case job, ok := <-jobs:
			if !ok {
				break loop
			}
			processed += job
		}
	}
	return processed
}

// Итерация по индексу: избегаем копирования тяжёлых структур (например, 256+ байт)
type Order struct {
	ID       string
	Total    int64
	Discount int64
	Payload  [256]byte
}

func ApplyFlatDiscount(orders []Order, flat int64) {
	for i := range orders {
		orders[i].Discount = flat
		if orders[i].Total > flat {
			orders[i].Total -= flat
		} else {
			orders[i].Total = 0
		}
	}
}`,
        caption: "Labeled break для select-циклов и мутация тяжёлых структур по индексу без копирования",
      },
      antiPattern: {
        title: "Бессмысленная копия при range по слайсу больших структур",
        badCode: `for _, order := range orders {
    // 1) Копирует всю структуру Order на каждой итерации
    // 2) Изменение НЕ сохраняется в orders!
    order.Total -= 100
}`,
        goodCode: `for i := range orders {
    // 1) 0 лишних копий
    // 2) Мутация применяется прямо к элементу слайса
    orders[i].Total -= 100
}`,
        explanation:
          "Если элемент слайса — не указатель, второй параметр `range` делает побитовую копию элемента на каждой итерации. Для чтения больших структур или любой записи используй `for i := range slice`.",
      },
    },
    {
      id: "if-else-idiomatic",
      title: "if / else, Guard Clauses, Comma-Ok и Обработка Ошибок",
      badge: "Clean Go",
      levelTag: "Idiomatic",
      summary:
        "Идиоматичный Go держит «счастливый путь» (happy path) прижатым к левому краю: вместо вложенных `if { ... } else { ... }` используй ранние выходы, `if init; cond` и `errors.Is` / `errors.As`.",
      paragraphs: [
        "Конструкция `if err := doWork(); err != nil { return err }` ограничивает область видимости `err` только блоком `if/else`, не засоряя внешнюю функцию. То же самое работает с comma-ok: `if val, ok := cache[key]; ok { return val }`.",
        "Золотое правило Go Code Review Comments: **не пиши `else` после `if`, который заканчивается на `return`, `continue` или `break`**. Каждый убранный `else` уменьшает когнитивную нагрузку и выравнивает основной поток логики по левой границе (Guard Clauses).",
        "Для веток с 3+ условиями заменяй цепочки `if ... else if ... else if ...` на **tagless `switch`** (`switch { case x < 0: ... case x == 0: ... }`) — он читается в разы чище и не требует `break`.",
        "При проверке ошибок в `if` **никогда не сравнивай через `err == ErrNotFound`** в коде, где ошибки оборачиваются через `fmt.Errorf(\"...: %w\", err)`. Всегда используй `errors.Is(err, ErrNotFound)` для sentinel-ошибок и `errors.As(err, &targetErr)` для типизированных структур (например, `*pgconn.PgError`).",
      ],
      codeExample: {
        filename: "if_idiomatic.go",
        language: "go",
        code: `package main

import (
	"errors"
	"fmt"
)

var (
	ErrNotFound = errors.New("not found")
	ErrForbidden = errors.New("forbidden")
)

type ValidationError struct {
	Field string
	Msg   string
}

func (e *ValidationError) Error() string {
	return fmt.Sprintf("invalid %s: %s", e.Field, e.Msg)
}

// Guard clauses + errors.Is / errors.As + tagless switch
func ClassifyError(err error) (httpCode int, retryable bool) {
	if err == nil {
		return 200, false
	}

	var valErr *ValidationError
	switch {
	case errors.As(err, &valErr):
		return 400, false
	case errors.Is(err, ErrForbidden):
		return 403, false
	case errors.Is(err, ErrNotFound):
		return 404, false
	default:
		return 500, true
	}
}`,
        caption: "Плоский control flow: ранний возврат + errors.As/Is внутри tagless switch",
      },
      comparisonTable: {
        headers: ["Конструкция", "Когда использовать", "Типичная ошибка"],
        rows: [
          ["if v, ok := m[k]; ok", "Проверка наличия ключа в map или type assertion", "Путать zero value (`0`, `\"\"`) с отсутствием ключа"],
          ["Guard Clause (`if bad { return }`)", "Валидация входа, обработка ошибок", "Оборачивать happy path в 4 уровня `else`"],
          ["`errors.Is(err, target)`", "Проверка sentinel-ошибок (`sql.ErrNoRows`, `context.Canceled`)", "Использовать `==` на обёрнутых через `%w` ошибках"],
          ["`errors.As(err, &typed)`", "Извлечение структурированной ошибки (`*pgconn.PgError`)", "Передать не-указатель на переменную целевого типа"],
          ["Tagless `switch {}`", "3+ взаимоисключающих условия с разными выражениями", "Писать длинную лесенку `if / else if / else if`"],
        ],
      },
    },
  ],
};

export const mod1Tasks: CourseTask[] = [
  {
    id: "m1-antifraud-aggregator",
    moduleSlug: "core-flow-maps",
    order: 1,
    title: "Антифрод-агрегатор платежей",
    subtitle: "map preallocation, дедупликация через struct{}, comma-ok и детерминированная сортировка",
    difficulty: "middle",
    xp: 120,
    estimatedMinutes: 15,
    levelBadge: "map + if + for",
    tags: ["map", "struct{}", "comma-ok", "sort", "antifraud"],
    kind: "go-test",
    scenario:
      "В платёжный шлюз приходит батч транзакций. Из-за сетевых ретраев клиенты иногда присылают дубликаты с одинаковым `IdempotencyKey`. Твоя задача — агрегировать общую сумму трат по каждому пользователю, отбросив дубликаты и отклонённые/некорректные платежи (`Amount <= 0`), а затем вернуть отсортированный список подозрительных пользователей, чья сумма превысила `limit`.",
    requirements: [
      "Игнорируй транзакции с `Amount <= 0` или пустым `UserID` (используй guard clauses в цикле).",
      "Если `IdempotencyKey` не пустой и уже встречался ранее — пропусти транзакцию как дубликат (используй `map[string]struct{}`).",
      "Суммируй `Amount` по каждому `UserID` в `map[string]int64`.",
      "Верни `Report`: `Totals` (суммы по каждому валидному пользователю), `FlaggedUsers` (пользователи с суммой строго больше `limit`, отсортированные по алфавиту!) и `DuplicatesSkipped` (сколько дубликатов отсеяли).",
      "Если входной слайс пуст — верни не-nil `Totals` (`make(map[string]int64)`) и пустой срез `FlaggedUsers`.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package antifraud

import "slices"

type Tx struct {
	IdempotencyKey string
	UserID         string
	Amount         int64 // в копейках
}

type Report struct {
	Totals            map[string]int64
	FlaggedUsers      []string
	DuplicatesSkipped int
}

// AnalyzeBatch агрегирует уникальные валидные транзакции и находит пользователей выше limit.
func AnalyzeBatch(txs []Tx, limit int64) Report {
	totals := make(map[string]int64, len(txs))
	_ = slices.Sort[[]string]

	// TODO: реализуй дедупликацию по IdempotencyKey, фильтрацию и подсчёт FlaggedUsers
	return Report{
		Totals:       totals,
		FlaggedUsers: []string{},
	}
}
`,
    goTestCode: `package antifraud

import (
	"reflect"
	"testing"
)

func TestAnalyzeBatch_DeduplicationAndFilter(t *testing.T) {
	txs := []Tx{
		{IdempotencyKey: "k1", UserID: "u_bob", Amount: 5000},
		{IdempotencyKey: "k1", UserID: "u_bob", Amount: 5000}, // дубликат
		{IdempotencyKey: "k2", UserID: "u_alice", Amount: 12000},
		{IdempotencyKey: "", UserID: "u_bob", Amount: 7000}, // без ключа -> не дубликат
		{IdempotencyKey: "", UserID: "u_bob", Amount: 1000},
		{IdempotencyKey: "k3", UserID: "u_charlie", Amount: -500}, // невалидная сумма
		{IdempotencyKey: "k4", UserID: "", Amount: 99999},         // пустой UserID
		{IdempotencyKey: "k5", UserID: "u_dave", Amount: 10000},   // ровно limit -> не флаг
		{IdempotencyKey: "k2", UserID: "u_alice", Amount: 12000},  // дубликат
	}

	got := AnalyzeBatch(txs, 10000)

	wantTotals := map[string]int64{
		"u_bob":   13000,
		"u_alice": 12000,
		"u_dave":  10000,
	}
	if !reflect.DeepEqual(got.Totals, wantTotals) {
		t.Fatalf("Totals = %v, want %v", got.Totals, wantTotals)
	}
	wantFlagged := []string{"u_alice", "u_bob"}
	if !reflect.DeepEqual(got.FlaggedUsers, wantFlagged) {
		t.Fatalf("FlaggedUsers = %v, want %v (должны быть отсортированы!)", got.FlaggedUsers, wantFlagged)
	}
	if got.DuplicatesSkipped != 2 {
		t.Fatalf("DuplicatesSkipped = %d, want 2", got.DuplicatesSkipped)
	}
}

func TestAnalyzeBatch_EmptyInput(t *testing.T) {
	got := AnalyzeBatch(nil, 100)
	if got.Totals == nil {
		t.Fatal("Totals must not be nil on empty input")
	}
	if len(got.Totals) != 0 || len(got.FlaggedUsers) != 0 || got.DuplicatesSkipped != 0 {
		t.Fatalf("unexpected non-empty report: %+v", got)
	}
}

func TestAnalyzeBatch_DeterministicOrder(t *testing.T) {
	txs := []Tx{
		{IdempotencyKey: "1", UserID: "z_user", Amount: 500},
		{IdempotencyKey: "2", UserID: "a_user", Amount: 500},
		{IdempotencyKey: "3", UserID: "m_user", Amount: 500},
	}
	for range 20 {
		got := AnalyzeBatch(txs, 100)
		want := []string{"a_user", "m_user", "z_user"}
		if !reflect.DeepEqual(got.FlaggedUsers, want) {
			t.Fatalf("нестабильный порядок FlaggedUsers: %v", got.FlaggedUsers)
		}
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Раздели пайплайн на два прохода",
        content:
          "Сначала пройдись по `txs` с помощью `for _, tx := range txs`, отфильтруй невалидные записи guard clauses (`if tx.UserID == \"\" || tx.Amount <= 0 { continue }`), проверь дубликаты через `seen := make(map[string]struct{}, len(txs))`, и накопи суммы в `totals`.",
      },
      {
        level: 2,
        title: "Проверка IdempotencyKey",
        content:
          "Если `tx.IdempotencyKey != \"\"`, проверь `if _, dup := seen[tx.IdempotencyKey]; dup { duplicates++; continue }` и затем запиши `seen[tx.IdempotencyKey] = struct{}{}`. Обрати внимание: пустые ключи не считаются дубликатами!",
      },
      {
        level: 3,
        title: "Сборка и сортировка FlaggedUsers",
        content:
          "После первого цикла обойди `for userID, sum := range totals`: если `sum > limit`, добавляй `userID` в `flagged`. В конце обязательно вызови `slices.Sort(flagged)` — иначе тест на детерминизм упадёт из-за рандомизации map.",
        codeSnippet: `flagged := make([]string, 0)
for userID, sum := range totals {
	if sum > limit {
		flagged = append(flagged, userID)
	}
}
slices.Sort(flagged)`,
      },
    ],
    solutionCode: `package antifraud

import "slices"

type Tx struct {
	IdempotencyKey string
	UserID         string
	Amount         int64
}

type Report struct {
	Totals            map[string]int64
	FlaggedUsers      []string
	DuplicatesSkipped int
}

func AnalyzeBatch(txs []Tx, limit int64) Report {
	totals := make(map[string]int64, len(txs))
	seen := make(map[string]struct{}, len(txs))
	duplicates := 0

	for _, tx := range txs {
		if tx.UserID == "" || tx.Amount <= 0 {
			continue
		}
		if tx.IdempotencyKey != "" {
			if _, exists := seen[tx.IdempotencyKey]; exists {
				duplicates++
				continue
			}
			seen[tx.IdempotencyKey] = struct{}{}
		}
		totals[tx.UserID] += tx.Amount
	}

	flagged := make([]string, 0)
	for userID, sum := range totals {
		if sum > limit {
			flagged = append(flagged, userID)
		}
	}
	slices.Sort(flagged)

	return Report{
		Totals:            totals,
		FlaggedUsers:      flagged,
		DuplicatesSkipped: duplicates,
	}
}
`,
    solutionExplanation:
      "Используем `map[string]struct{}` для нулевых затрат памяти на множество ключей идемпотентности, guard clauses для плоского цикла, и `slices.Sort` для гарантии детерминированного вывода после итерации по map.",
  },
  {
    id: "m1-bug-hunt-discounts",
    moduleSlug: "core-flow-maps",
    order: 2,
    title: "Bug Hunt: Сломанный движок скидок",
    subtitle: "Найди 3 классических бага с for-range копией, nil-map паникой и мутацией на месте",
    difficulty: "middle",
    xp: 140,
    estimatedMinutes: 12,
    levelBadge: "Bug Hunt",
    tags: ["for-range", "nil-map", "mutation", "debugging"],
    kind: "go-test",
    scenario:
      "Джуниор написал сервис применения промокодов `ApplyPromos`, и в проде всё сломалось: 1) скидки вообще не применяются к заказам, 2) при подсчёте статистики использованных купонов сервис падает с `panic: assignment to entry in nil map`, 3) если скидка больше цены заказа, цена уходит в минус! Найди и исправь все баги.",
    requirements: [
      "Применяй скидку (в процентах `0..100`) напрямую к элементам входного слайса `orders` (итерация по индексу!).",
      "Считай сумму скидки целочисленно: `discount := (order.Price * pct) / 100`. Итоговая цена не может быть меньше `0`.",
      "Учитывай промокод только если он есть в `promos` (через comma-ok) и его процент `> 0` (ограничь сверху 100%).",
      "Верни статистику `map[string]int` (сколько раз каждый промокод реально был применён) — без паники на nil-map!",
      "Если `promos == nil`, функция не должна паниковать, просто возвращает пустую не-nil мапу статистики.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package promos

type Order struct {
	ID        string
	PromoCode string
	Price     int64
	Discount  int64
}

// ApplyPromos содержит 3 продакшн-бага. Почини их!
func ApplyPromos(orders []Order, promos map[string]int64) map[string]int {
	var used map[string]int // БАГ #1: nil map!

	// БАГ #2: range копирует структуру Order по значению!
	for _, o := range orders {
		pct := promos[o.PromoCode]
		if pct > 0 {
			// БАГ #3: нет защиты от pct > 100 и отрицательной цены!
			disc := (o.Price * pct) / 100
			o.Discount = disc
			o.Price -= disc
			used[o.PromoCode]++
		}
	}

	return used
}
`,
    goTestCode: `package promos

import (
	"reflect"
	"testing"
)

func TestApplyPromos_MutatesInPlace(t *testing.T) {
	orders := []Order{
		{ID: "o1", PromoCode: "GO20", Price: 1000},
		{ID: "o2", PromoCode: "UNKNOWN", Price: 500},
		{ID: "o3", PromoCode: "VIP150", Price: 800},
		{ID: "o4", PromoCode: "GO20", Price: 2000},
		{ID: "o5", PromoCode: "ZERO", Price: 300},
	}
	promos := map[string]int64{
		"GO20":   20,
		"VIP150": 150, // должно быть ограничено 100%
		"ZERO":   0,
	}

	used := ApplyPromos(orders, promos)

	if orders[0].Price != 800 || orders[0].Discount != 200 {
		t.Fatalf("order[0] = %+v, want Price=800 Discount=200", orders[0])
	}
	if orders[1].Price != 500 || orders[1].Discount != 0 {
		t.Fatalf("order[1] = %+v, want untouched Price=500", orders[1])
	}
	if orders[2].Price != 0 || orders[2].Discount != 800 {
		t.Fatalf("order[2] = %+v, want Price=0 Discount=800 (clamped at 100%%)", orders[2])
	}
	if orders[3].Price != 1600 || orders[3].Discount != 400 {
		t.Fatalf("order[3] = %+v, want Price=1600 Discount=400", orders[3])
	}

	wantUsed := map[string]int{"GO20": 2, "VIP150": 1}
	if !reflect.DeepEqual(used, wantUsed) {
		t.Fatalf("used = %v, want %v", used, wantUsed)
	}
}

func TestApplyPromos_NilPromos(t *testing.T) {
	orders := []Order{{ID: "o1", PromoCode: "SAVE", Price: 1000}}
	used := ApplyPromos(orders, nil)
	if used == nil {
		t.Fatal("returned map must not be nil")
	}
	if len(used) != 0 || orders[0].Price != 1000 {
		t.Fatalf("unexpected mutation on nil promos: orders=%+v used=%v", orders, used)
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Инициализация map и итерация по индексу",
        content:
          "Замени `var used map[string]int` на `used := make(map[string]int)` и цикл `for _, o := range orders` на `for i := range orders`, работая через указатель `o := &orders[i]`.",
      },
      {
        level: 2,
        title: "Comma-ok и clamp процентов",
        content:
          "Проверяй наличие промокода через `pct, ok := promos[o.PromoCode]`. Если `!ok || pct <= 0`, делай `continue`. Если `pct > 100`, приравняй `pct = 100`.",
      },
      {
        level: 3,
        title: "Защита от отрицательной цены",
        content:
          "Даже если `o.Price <= 0`, пропускай заказ. При `pct == 100` скидка равна `o.Price`, и `o.Price -= disc` даст ровно `0`.",
        codeSnippet: `for i := range orders {
	o := &orders[i]
	if o.Price <= 0 {
		continue
	}
	pct, ok := promos[o.PromoCode]
	if !ok || pct <= 0 {
		continue
	}
	if pct > 100 {
		pct = 100
	}
	disc := (o.Price * pct) / 100
	o.Discount = disc
	o.Price -= disc
	used[o.PromoCode]++
}`,
      },
    ],
    solutionCode: `package promos

type Order struct {
	ID        string
	PromoCode string
	Price     int64
	Discount  int64
}

func ApplyPromos(orders []Order, promos map[string]int64) map[string]int {
	used := make(map[string]int, len(promos))

	for i := range orders {
		o := &orders[i]
		if o.Price <= 0 {
			continue
		}
		pct, ok := promos[o.PromoCode]
		if !ok || pct <= 0 {
			continue
		}
		if pct > 100 {
			pct = 100
		}
		disc := (o.Price * pct) / 100
		o.Discount = disc
		o.Price -= disc
		used[o.PromoCode]++
	}

	return used
}
`,
    solutionExplanation:
      "Взятие указателя `o := &orders[i]` внутри `for i := range orders` избегает копирования и мутирует элементы слайса напрямую. `make(map[string]int)` устраняет панику записи в nil-map, а чтение из nil `promos` безопасно благодаря семантике Go.",
  },
  {
    id: "m1-concurrent-rate-limiter",
    moduleSlug: "core-flow-maps",
    order: 3,
    title: "Sliding Window Rate Limiter (-race!)",
    subtitle: "Потокобезопасная map под sync.Mutex, очистка окна и защита от утечки бакетов",
    difficulty: "senior",
    xp: 180,
    estimatedMinutes: 20,
    levelBadge: "go test -race",
    tags: ["map", "sync.Mutex", "race-detector", "memory-leak"],
    kind: "go-test",
    enableRaceFlag: true,
    scenario:
      "Тесты этой задачи запускаются с включённым **Go Race Detector (`go test -race`)**! Реализуй потокобезопасный оконный Rate Limiter: для каждого клиента (`clientID`) хранится список timestamp-ов его запросов в окне `window`. Если число свежих запросов меньше `limit` — пропускаем запрос (`true`), иначе отклоняем (`false`). Плюс реализуй метод `Compact(now)`, который удаляет клиентов без активных запросов и пересоздаёт map, чтобы освободить бакеты памяти.",
    requirements: [
      "`Allow(clientID string, now time.Time) bool` должен быть полностью потокобезопасен (проходит `-race` под нагрузкой из 32 горутин).",
      "Окно считается так: запрос `ts` считается актуальным, если `now.Sub(ts) < l.window` (строго меньше `window`). Устаревшие записи отфильтровываются.",
      "Если актуальных запросов `< l.limit` — добавляем `now`, сохраняем обновлённый срез и возвращаем `true`. Иначе сохраняем очищенный срез и возвращаем `false`.",
      "`Compact(now time.Time) int` удаляет всех клиентов, у которых не осталось актуальных запросов, **пересоздаёт внутреннюю map** (компактизация бакетов!) и возвращает число удалённых клиентов.",
      "`ActiveClients() int` потокобезопасно возвращает `len(l.hits)`.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package ratelimit

import (
	"sync"
	"time"
)

type Limiter struct {
	mu     sync.Mutex
	limit  int
	window time.Duration
	hits   map[string][]time.Time
}

func NewLimiter(limit int, window time.Duration) *Limiter {
	return &Limiter{
		limit:  limit,
		window: window,
		hits:   make(map[string][]time.Time),
	}
}

func (l *Limiter) Allow(clientID string, now time.Time) bool {
	// TODO: потокобезопасно отфильтруй старые timestamps и проверь limit
	return false
}

func (l *Limiter) Compact(now time.Time) int {
	// TODO: очисти протухших клиентов и пересоздай map, верни кол-во удалённых
	return 0
}

func (l *Limiter) ActiveClients() int {
	l.mu.Lock()
	defer l.mu.Unlock()
	return len(l.hits)
}
`,
    goTestCode: `package ratelimit

import (
	"fmt"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestLimiter_SlidingWindow(t *testing.T) {
	l := NewLimiter(3, 10*time.Second)
	t0 := time.Date(2026, 1, 1, 12, 0, 0, 0, time.UTC)

	if !l.Allow("ip1", t0) {
		t.Fatal("1st request should pass")
	}
	if !l.Allow("ip1", t0.Add(2*time.Second)) {
		t.Fatal("2nd request should pass")
	}
	if !l.Allow("ip1", t0.Add(5*time.Second)) {
		t.Fatal("3rd request should pass")
	}
	if l.Allow("ip1", t0.Add(6*time.Second)) {
		t.Fatal("4th request within window must be rejected")
	}
	// At t0+10s, t0 expires (now.Sub(t0) == 10s, not < 10s)
	if !l.Allow("ip1", t0.Add(10*time.Second)) {
		t.Fatal("request after first entry expired should pass")
	}
	if l.Allow("ip1", t0.Add(11*time.Second)) {
		t.Fatal("limit should be full again (t+2, t+5, t+10)")
	}
}

func TestLimiter_Compact(t *testing.T) {
	l := NewLimiter(2, 5*time.Second)
	t0 := time.Now()
	l.Allow("old1", t0)
	l.Allow("old2", t0)
	l.Allow("fresh", t0.Add(4*time.Second))

	removed := l.Compact(t0.Add(6 * time.Second))
	if removed != 2 {
		t.Fatalf("Compact removed = %d, want 2", removed)
	}
	if l.ActiveClients() != 1 {
		t.Fatalf("ActiveClients = %d, want 1", l.ActiveClients())
	}
}

func TestLimiter_ConcurrencyRace(t *testing.T) {
	l := NewLimiter(5, time.Minute)
	now := time.Now()
	var allowed atomic.Int64
	var wg sync.WaitGroup

	for g := range 32 {
		wg.Add(1)
		go func(id int) {
			defer wg.Done()
			if l.Allow("shared-client", now) {
				allowed.Add(1)
			}
			l.Allow(fmt.Sprintf("client-%d", id%4), now)
			if id%8 == 0 {
				l.Compact(now)
			}
			_ = l.ActiveClients()
		}(g)
	}
	wg.Wait()

	if allowed.Load() != 5 {
		t.Fatalf("concurrent allowed for shared-client = %d, want exactly 5", allowed.Load())
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Блокировка и фильтрация среза",
        content:
          "В начале `Allow` возьми `l.mu.Lock()` и `defer l.mu.Unlock()`. Пройди по `l.hits[clientID]` и оставь только те `ts`, для которых `now.Sub(ts) < l.window`.",
      },
      {
        level: 2,
        title: "Фильтрация без лишних аллокаций",
        content:
          "Можно фильтровать in-place: `kept := entries[:0]`, затем для каждого свежего `ts` делать `kept = append(kept, ts)`. После цикла проверь `if len(kept) >= l.limit`.",
      },
      {
        level: 3,
        title: "Компактизация map в Compact",
        content:
          "В `Compact` создай `fresh := make(map[string][]time.Time, len(l.hits))`. Для каждого ключа оставь только свежие timestamps; если их > 0 — скопируй в `fresh[k]`, иначе увеличь счётчик `removed++`. В конце `l.hits = fresh`.",
        codeSnippet: `fresh := make(map[string][]time.Time, len(l.hits))
removed := 0
for k, entries := range l.hits {
	kept := entries[:0]
	for _, ts := range entries {
		if now.Sub(ts) < l.window {
			kept = append(kept, ts)
		}
	}
	if len(kept) == 0 {
		removed++
		continue
	}
	fresh[k] = kept
}
l.hits = fresh`,
      },
    ],
    solutionCode: `package ratelimit

import (
	"sync"
	"time"
)

type Limiter struct {
	mu     sync.Mutex
	limit  int
	window time.Duration
	hits   map[string][]time.Time
}

func NewLimiter(limit int, window time.Duration) *Limiter {
	return &Limiter{
		limit:  limit,
		window: window,
		hits:   make(map[string][]time.Time),
	}
}

func (l *Limiter) Allow(clientID string, now time.Time) bool {
	l.mu.Lock()
	defer l.mu.Unlock()

	entries := l.hits[clientID]
	kept := entries[:0]
	for _, ts := range entries {
		if now.Sub(ts) < l.window {
			kept = append(kept, ts)
		}
	}

	if len(kept) >= l.limit {
		l.hits[clientID] = kept
		return false
	}

	kept = append(kept, now)
	l.hits[clientID] = kept
	return true
}

func (l *Limiter) Compact(now time.Time) int {
	l.mu.Lock()
	defer l.mu.Unlock()

	fresh := make(map[string][]time.Time, len(l.hits))
	removed := 0

	for k, entries := range l.hits {
		kept := entries[:0]
		for _, ts := range entries {
			if now.Sub(ts) < l.window {
				kept = append(kept, ts)
			}
		}
		if len(kept) == 0 {
			removed++
			continue
		}
		fresh[k] = kept
	}

	l.hits = fresh
	return removed
}

func (l *Limiter) ActiveClients() int {
	l.mu.Lock()
	defer l.mu.Unlock()
	return len(l.hits)
}
`,
    solutionExplanation:
      "`sync.Mutex` гарантирует атомарность чтения, фильтрации и записи (под `go test -race` ни одного data race). Пересоздание `l.hits = fresh` решает классическую утечку памяти Go-мап после всплесков трафика.",
  },
  {
    id: "m1-labeled-matrix-dispatch",
    moduleSlug: "core-flow-maps",
    order: 4,
    title: "Диспетчер складов: Labeled Loops",
    subtitle: "Управление вложенными циклами через labeled break / continue и guard clauses",
    difficulty: "middle",
    xp: 130,
    estimatedMinutes: 12,
    levelBadge: "for labels",
    tags: ["for", "labels", "break", "continue", "guard-clauses"],
    kind: "go-test",
    scenario:
      "Логистическая система ищет первый подходящий слот отгрузки на одном из складов. Каждый склад имеет список зон (`[]Zone`), а каждая зона — список слотов (`[]Slot`). Если у склада флаг `Maintenance == true`, пропускаем весь склад. Если внутри зоны встречается слот с `Hazard == true`, вся эта **зона** считается небезопасной и должна быть пропущена целиком (`continue` к следующей зоне!). Как только найден первый слот со статусом `Free` и `Capacity >= required`, немедленно останови поиск и верни его координаты.",
    requirements: [
      "Обойди `warehouses` → `zones` → `slots` в исходном порядке.",
      "Если `warehouse.Maintenance` — пропусти склад.",
      "Если в зоне есть ХОТЯ БЫ ОДИН слот с `Hazard == true` (даже если до него был свободный слот! Подумай, как проверить!), вся зона пропускается.",
      "Подходящий слот: `slot.Free && slot.Capacity >= required`. Верни `(Match{WarehouseID, ZoneID, SlotID}, true)`.",
      "Если ничего не найдено или `required <= 0`, верни `(Match{}, false)`.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package dispatch

type Slot struct {
	ID       string
	Free     bool
	Hazard   bool
	Capacity int
}

type Zone struct {
	ID    string
	Slots []Slot
}

type Warehouse struct {
	ID          string
	Maintenance bool
	Zones       []Zone
}

type Match struct {
	WarehouseID string
	ZoneID      string
	SlotID      string
}

func FindFirstSafeSlot(warehouses []Warehouse, required int) (Match, bool) {
	if required <= 0 {
		return Match{}, false
	}

	// TODO: используй labeled continue / break для обхода складов, зон и слотов
	return Match{}, false
}
`,
    goTestCode: `package dispatch

import "testing"

func TestFindFirstSafeSlot_SkipsHazardZoneEvenAfterCandidate(t *testing.T) {
	whs := []Warehouse{
		{
			ID:          "wh-maint",
			Maintenance: true,
			Zones: []Zone{{
				ID:    "z0",
				Slots: []Slot{{ID: "s0", Free: true, Capacity: 100}},
			}},
		},
		{
			ID: "wh-1",
			Zones: []Zone{
				{
					ID: "z-hazard",
					Slots: []Slot{
						{ID: "s-trap", Free: true, Capacity: 50}, // подходит, но дальше в зоне Hazard!
						{ID: "s-bad", Free: false, Hazard: true, Capacity: 10},
					},
				},
				{
					ID: "z-safe",
					Slots: []Slot{
						{ID: "s-small", Free: true, Capacity: 10},
						{ID: "s-ok", Free: true, Capacity: 30},
					},
				},
			},
		},
	}

	got, ok := FindFirstSafeSlot(whs, 25)
	if !ok {
		t.Fatal("expected match, got false")
	}
	want := Match{WarehouseID: "wh-1", ZoneID: "z-safe", SlotID: "s-ok"}
	if got != want {
		t.Fatalf("got %+v, want %+v", got, want)
	}
}

func TestFindFirstSafeSlot_NotFoundAndInvalid(t *testing.T) {
	whs := []Warehouse{
		{ID: "wh-1", Zones: []Zone{{ID: "z1", Slots: []Slot{{ID: "s1", Free: false, Capacity: 100}}}}},
	}
	if _, ok := FindFirstSafeSlot(whs, 10); ok {
		t.Fatal("expected false when no free slot")
	}
	if _, ok := FindFirstSafeSlot(whs, 0); ok {
		t.Fatal("expected false when required <= 0")
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Ловушка с Hazard после кандидата",
        content:
          "Обрати внимание на требование: если слот #1 подходит, но слот #2 в этой же зоне имеет `Hazard == true`, всю зону нужно отбросить! Поэтому внутри зоны запоминай первый подходящий слот в локальной переменной, но НЕ возвращай его, пока не пройдёшь всю зону (либо сделай быстрый pre-check на Hazard).",
      },
      {
        level: 2,
        title: "Метка на цикл по зонам",
        content:
          "Поставь метку `zoneLoop:` перед `for _, z := range w.Zones`. Если внутри `for _, s := range z.Slots` встречаешь `s.Hazard`, делай `continue zoneLoop` — это мгновенно перейдёт к следующей зоне!",
      },
      {
        level: 3,
        title: "Полная структура с метками",
        content:
          "Храни `candidateID := \"\"` внутри `zoneLoop`. После окончания цикла по слотам проверь `if candidateID != \"\"` — если кандидат найден и зона не прервалась по `Hazard`, возвращай `Match`!",
        codeSnippet: `for _, w := range warehouses {
	if w.Maintenance {
		continue
	}
zoneLoop:
	for _, z := range w.Zones {
		candidate := ""
		for _, s := range z.Slots {
			if s.Hazard {
				continue zoneLoop
			}
			if candidate == "" && s.Free && s.Capacity >= required {
				candidate = s.ID
			}
		}
		if candidate != "" {
			return Match{WarehouseID: w.ID, ZoneID: z.ID, SlotID: candidate}, true
		}
	}
}`,
      },
    ],
    solutionCode: `package dispatch

type Slot struct {
	ID       string
	Free     bool
	Hazard   bool
	Capacity int
}

type Zone struct {
	ID    string
	Slots []Slot
}

type Warehouse struct {
	ID          string
	Maintenance bool
	Zones       []Zone
}

type Match struct {
	WarehouseID string
	ZoneID      string
	SlotID      string
}

func FindFirstSafeSlot(warehouses []Warehouse, required int) (Match, bool) {
	if required <= 0 {
		return Match{}, false
	}

	for _, w := range warehouses {
		if w.Maintenance {
			continue
		}
	zoneLoop:
		for _, z := range w.Zones {
			candidate := ""
			for _, s := range z.Slots {
				if s.Hazard {
					continue zoneLoop
				}
				if candidate == "" && s.Free && s.Capacity >= required {
					candidate = s.ID
				}
			}
			if candidate != "" {
				return Match{
					WarehouseID: w.ID,
					ZoneID:      z.ID,
					SlotID:      candidate,
				}, true
			}
		}
	}

	return Match{}, false
}
`,
    solutionExplanation:
      "Метка `zoneLoop:` позволяет одним `continue zoneLoop` сбросить всю зону при обнаружении `Hazard`, не заводя булевых флагов `isSafe` и лишних уровней `if`.",
  },
  {
    id: "m1-error-classifier",
    moduleSlug: "core-flow-maps",
    order: 5,
    title: "Умный классификатор ошибок (if / switch)",
    subtitle: "errors.Is, errors.As, цепочки %w и tagless switch для HTTP и Retry-политики",
    difficulty: "middle-plus",
    xp: 150,
    estimatedMinutes: 15,
    levelBadge: "if + errors",
    tags: ["if-else", "switch", "errors.Is", "errors.As"],
    kind: "go-test",
    scenario:
      "В микросервисах ошибки оборачиваются на каждом слое через `fmt.Errorf(\"repo: %w\", err)`. Напиши функцию `Classify(err error) Decision`, которая безопасно разбирает любую цепочку ошибок и решает: какой HTTP-статус вернуть клиенту, стоит ли ретраить запрос, и какое безопасное сообщение отдать наружу (не сливая внутренние детали!).",
    requirements: [
      "`err == nil` → `Status: 200, Retryable: false, PublicMsg: \"ok\"`.",
      "`*RateLimitError` (через `errors.As`) → `Status: 429, Retryable: true, PublicMsg: fmt.Sprintf(\"retry after %ds\", rl.RetryAfterSec)`.",
      "`*ValidationError` (через `errors.As`) → `Status: 400, Retryable: false, PublicMsg: \"invalid field: \" + ve.Field`.",
      "`ErrNotFound` (через `errors.Is`) → `Status: 404, Retryable: false, PublicMsg: \"resource not found\"`.",
      "`context.DeadlineExceeded` → `Status: 504, Retryable: true, PublicMsg: \"upstream timeout\"`.",
      "`context.Canceled` → `Status: 499, Retryable: false, PublicMsg: \"client canceled\"`.",
      "Любая другая ошибка → `Status: 500, Retryable: true, PublicMsg: \"internal error\"`.",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package errclass

import (
	"context"
	"errors"
	"fmt"
)

var ErrNotFound = errors.New("not found")

type ValidationError struct {
	Field string
	Cause string
}

func (e *ValidationError) Error() string {
	return fmt.Sprintf("validation failed on %s: %s", e.Field, e.Cause)
}

type RateLimitError struct {
	RetryAfterSec int
}

func (e *RateLimitError) Error() string {
	return fmt.Sprintf("rate limited for %ds", e.RetryAfterSec)
}

type Decision struct {
	Status    int
	Retryable bool
	PublicMsg string
}

func Classify(err error) Decision {
	_ = context.Canceled
	// TODO: классифицируй ошибку через errors.As / errors.Is и tagless switch
	return Decision{}
}
`,
    goTestCode: `package errclass

import (
	"context"
	"errors"
	"fmt"
	"testing"
)

func TestClassify(t *testing.T) {
	tests := []struct {
		name string
		err  error
		want Decision
	}{
		{"nil", nil, Decision{200, false, "ok"}},
		{"wrapped not found", fmt.Errorf("user repo: %w", ErrNotFound), Decision{404, false, "resource not found"}},
		{"wrapped validation", fmt.Errorf("handler: %w", &ValidationError{Field: "email", Cause: "bad format"}), Decision{400, false, "invalid field: email"}},
		{"wrapped rate limit", fmt.Errorf("gateway: %w", &RateLimitError{RetryAfterSec: 30}), Decision{429, true, "retry after 30s"}},
		{"deadline", fmt.Errorf("pg query: %w", context.DeadlineExceeded), Decision{504, true, "upstream timeout"}},
		{"canceled", fmt.Errorf("stream: %w", context.Canceled), Decision{499, false, "client canceled"}},
		{"unknown db crash", errors.New("FATAL: password auth failed for postgres"), Decision{500, true, "internal error"}},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := Classify(tc.err)
			if got != tc.want {
				t.Fatalf("Classify(%v) = %+v, want %+v", tc.err, got, tc.want)
			}
		})
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Объяви переменные-приёмники для errors.As",
        content:
          "Перед `switch` объяви `var rlErr *RateLimitError` и `var valErr *ValidationError`. Тогда в `case errors.As(err, &rlErr):` переменная `rlErr` уже будет заполнена!",
      },
      {
        level: 2,
        title: "Не забудь guard clause для nil",
        content:
          "Первым делом проверь `if err == nil { return Decision{Status: 200, PublicMsg: \"ok\"} }`. Это избавит от лишнего ветвления.",
      },
      {
        level: 3,
        title: "Tagless switch",
        content:
          "Используй `switch { case errors.As(...): ... case errors.Is(...): ... default: ... }`. Так каждая ветка читается как таблица маршрутизации.",
        codeSnippet: `var rlErr *RateLimitError
var valErr *ValidationError

switch {
case errors.As(err, &rlErr):
	return Decision{Status: 429, Retryable: true, PublicMsg: fmt.Sprintf("retry after %ds", rlErr.RetryAfterSec)}
case errors.As(err, &valErr):
	return Decision{Status: 400, Retryable: false, PublicMsg: "invalid field: " + valErr.Field}
case errors.Is(err, ErrNotFound):
	return Decision{Status: 404, Retryable: false, PublicMsg: "resource not found"}
}`,
      },
    ],
    solutionCode: `package errclass

import (
	"context"
	"errors"
	"fmt"
)

var ErrNotFound = errors.New("not found")

type ValidationError struct {
	Field string
	Cause string
}

func (e *ValidationError) Error() string {
	return fmt.Sprintf("validation failed on %s: %s", e.Field, e.Cause)
}

type RateLimitError struct {
	RetryAfterSec int
}

func (e *RateLimitError) Error() string {
	return fmt.Sprintf("rate limited for %ds", e.RetryAfterSec)
}

type Decision struct {
	Status    int
	Retryable bool
	PublicMsg string
}

func Classify(err error) Decision {
	if err == nil {
		return Decision{Status: 200, Retryable: false, PublicMsg: "ok"}
	}

	var rlErr *RateLimitError
	var valErr *ValidationError

	switch {
	case errors.As(err, &rlErr):
		return Decision{
			Status:    429,
			Retryable: true,
			PublicMsg: fmt.Sprintf("retry after %ds", rlErr.RetryAfterSec),
		}
	case errors.As(err, &valErr):
		return Decision{
			Status:    400,
			Retryable: false,
			PublicMsg: "invalid field: " + valErr.Field,
		}
	case errors.Is(err, ErrNotFound):
		return Decision{
			Status:    404,
			Retryable: false,
			PublicMsg: "resource not found",
		}
	case errors.Is(err, context.DeadlineExceeded):
		return Decision{
			Status:    504,
			Retryable: true,
			PublicMsg: "upstream timeout",
		}
	case errors.Is(err, context.Canceled):
		return Decision{
			Status:    499,
			Retryable: false,
			PublicMsg: "client canceled",
		}
	default:
		return Decision{
			Status:    500,
			Retryable: true,
			PublicMsg: "internal error",
		}
	}
}
`,
    solutionExplanation:
      "Комбинация `errors.As`/`errors.Is` внутри tagless `switch` корректно раскручивает сколь угодно глубокие цепочки `%w` и гарантирует, что сырые ошибки БД никогда не утекут клиенту.",
  },
  {
    id: "m1-inverted-index",
    moduleSlug: "core-flow-maps",
    order: 6,
    title: "Инвертированный индекс (Nested Maps + Set Ops)",
    subtitle: "map[string]map[string]struct{}, пересечение AND и разность NOT с оптимизацией",
    difficulty: "middle-plus",
    xp: 160,
    estimatedMinutes: 18,
    levelBadge: "Nested Maps",
    tags: ["nested-map", "set-operations", "slices.Sort", "search"],
    kind: "go-test",
    scenario:
      "Построй быстрый in-memory поисковый индекс для сервиса документации (как мини-Elasticsearch). Документы индексируются по тегам в структуру `map[string]map[string]struct{}` (`tag -> set of docIDs`). Реализуй `Add`, `RemoveDoc` и `Query(mustTags, excludeTags)` (операции пересечения `AND` и исключения `NOT`).",
    requirements: [
      "`Add(docID string, tags ...string)`: добавляет `docID` ко всем непустым тегам (не забывай инициализировать внутреннюю `map`!).",
      "`RemoveDoc(docID string)`: удаляет `docID` из всех тегов; если у тега не осталось документов — удали сам ключ тега из внешней map (чтобы не копить пустые бакеты).",
      "`Query(mustTags, excludeTags []string) []string`: находит все `docID`, у которых есть КАЖДЫЙ тег из `mustTags` и НЕТ НИ ОДНОГО тега из `excludeTags`.",
      "Если `mustTags` пуст — верни пустой срез `[]string{}`. Если хотя бы одного тега из `mustTags` нет в индексе — мгновенно верни `[]string{}`.",
      "Результат `Query` всегда отсортирован по алфавиту (`slices.Sort`).",
    ],
    entryFile: "solution.go",
    language: "go",
    starterCode: `package tagindex

import "slices"

type Index struct {
	byTag map[string]map[string]struct{}
}

func NewIndex() *Index {
	return &Index{
		byTag: make(map[string]map[string]struct{}),
	}
}

func (idx *Index) Add(docID string, tags ...string) {
	// TODO: инициализируй вложенную map при необходимости и добавь docID
}

func (idx *Index) RemoveDoc(docID string) {
	// TODO: удали docID из всех тегов и удаляй опустевшие теги
}

func (idx *Index) Query(mustTags, excludeTags []string) []string {
	_ = slices.Sort[[]string]
	// TODO: реализуй AND по mustTags и NOT по excludeTags, отсортируй результат
	return []string{}
}

func (idx *Index) TagCount() int {
	return len(idx.byTag)
}
`,
    goTestCode: `package tagindex

import (
	"reflect"
	"testing"
)

func TestIndex_QueryAndRemove(t *testing.T) {
	idx := NewIndex()
	idx.Add("doc-3", "go", "postgres", "grpc")
	idx.Add("doc-1", "go", "postgres", "http")
	idx.Add("doc-2", "go", "grpc", "deprecated")
	idx.Add("doc-4", "rust", "postgres")

	got := idx.Query([]string{"go", "postgres"}, nil)
	want := []string{"doc-1", "doc-3"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("AND query = %v, want %v", got, want)
	}

	gotEx := idx.Query([]string{"go"}, []string{"deprecated", "http"})
	wantEx := []string{"doc-3"}
	if !reflect.DeepEqual(gotEx, wantEx) {
		t.Fatalf("AND+NOT query = %v, want %v", gotEx, wantEx)
	}

	if gotMiss := idx.Query([]string{"go", "nonexistent"}, nil); len(gotMiss) != 0 {
		t.Fatalf("expected empty for missing tag, got %v", gotMiss)
	}
	if gotEmpty := idx.Query(nil, []string{"go"}); len(gotEmpty) != 0 {
		t.Fatalf("expected empty when mustTags is empty, got %v", gotEmpty)
	}

	idx.RemoveDoc("doc-4")
	if gotRust := idx.Query([]string{"rust"}, nil); len(gotRust) != 0 {
		t.Fatalf("rust tag should be empty after RemoveDoc, got %v", gotRust)
	}
	// Тег "rust" должен быть полностью удалён из внешней map
	if idx.TagCount() != 5 { // go, postgres, grpc, http, deprecated
		t.Fatalf("TagCount = %d, want 5 (пустой тег rust должен быть удалён)", idx.TagCount())
	}
}
`,
    hints: [
      {
        level: 1,
        title: "Инициализация вложенной map в Add",
        content:
          "Перед записью `idx.byTag[tag][docID] = struct{}{}` проверь `if idx.byTag[tag] == nil { idx.byTag[tag] = make(map[string]struct{}) }`.",
      },
      {
        level: 2,
        title: "Оптимизация пересечения (AND)",
        content:
          "Для пересечения начни с множества первого тега `mustTags[0]` (или, ещё круче, самого маленького множества среди `mustTags`!). Затем для каждого `docID` проверь через `for`, присутствует ли он во всех остальных `mustTags` и отсутствует ли во всех `excludeTags`.",
      },
      {
        level: 3,
        title: "Удаление пустых тегов во время range",
        content:
          "В Go полностью безопасно вызывать `delete(idx.byTag, tag)` прямо внутри `for tag, docs := range idx.byTag`!",
        codeSnippet: `for tag, docs := range idx.byTag {
	delete(docs, docID)
	if len(docs) == 0 {
		delete(idx.byTag, tag)
	}
}`,
      },
    ],
    solutionCode: `package tagindex

import "slices"

type Index struct {
	byTag map[string]map[string]struct{}
}

func NewIndex() *Index {
	return &Index{
		byTag: make(map[string]map[string]struct{}),
	}
}

func (idx *Index) Add(docID string, tags ...string) {
	if docID == "" {
		return
	}
	for _, tag := range tags {
		if tag == "" {
			continue
		}
		if idx.byTag[tag] == nil {
			idx.byTag[tag] = make(map[string]struct{})
		}
		idx.byTag[tag][docID] = struct{}{}
	}
}

func (idx *Index) RemoveDoc(docID string) {
	for tag, docs := range idx.byTag {
		delete(docs, docID)
		if len(docs) == 0 {
			delete(idx.byTag, tag)
		}
	}
}

func (idx *Index) Query(mustTags, excludeTags []string) []string {
	if len(mustTags) == 0 {
		return []string{}
	}

	// Выбираем самое маленькое множество среди mustTags для минимального числа проверок
	smallest := idx.byTag[mustTags[0]]
	if len(smallest) == 0 {
		return []string{}
	}
	for _, tag := range mustTags[1:] {
		docs := idx.byTag[tag]
		if len(docs) == 0 {
			return []string{}
		}
		if len(docs) < len(smallest) {
			smallest = docs
		}
	}

	result := make([]string, 0, len(smallest))
docLoop:
	for docID := range smallest {
		for _, tag := range mustTags {
			if _, ok := idx.byTag[tag][docID]; !ok {
				continue docLoop
			}
		}
		for _, tag := range excludeTags {
			if _, banned := idx.byTag[tag][docID]; banned {
				continue docLoop
			}
		}
		result = append(result, docID)
	}

	slices.Sort(result)
	return result
}

func (idx *Index) TagCount() int {
	return len(idx.byTag)
}
`,
    solutionExplanation:
      "Выбор наименьшего множества среди `mustTags` резко ускоряет пересечение (классический трюк поисковых движков), `continue docLoop` делает фильтрацию плоской, а удаление пустых тегов в `RemoveDoc` предотвращает утечку ключей.",
  },
];
