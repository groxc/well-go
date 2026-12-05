import type { CourseModule, CourseTask } from "@/types/course";

export const nextMod1AppRouter: CourseModule = {
  slug: "next-app-router-core",
  courseId: "nextjs-go",
  order: 1,
  title: "Next.js + Go · Модуль 1: App Router, RSC, Фишки и Кэширование",
  shortTitle: "App Router & RSC",
  subtitle: "Server vs Client Components, Donut Pattern, async params, Route Handlers, Streaming и use cache",
  description:
    "Все главные фишки современного Next.js (15/16 App Router) без воды: как грамотно делить код между сервером и клиентом, как не раздувать JS-бандл, как работают async params/searchParams, Route Handlers на Web API, Suspense Streaming и точечная инвалидация кэша по тегам (cacheTag / revalidateTag).",
  accent: "crimson",
  icon: "layers",
  estimatedHours: "3–4 часа",
  skills: [
    "Server vs Client Components",
    "Donut Pattern (children)",
    "async params & searchParams",
    "Route Handlers (Web API)",
    "Suspense Streaming",
    "use cache & cacheTag",
  ],
  theory: [
    {
      id: "next-rsc-vs-client",
      title: "Server Components vs Client Components и «Donut Pattern»",
      badge: "App Router",
      levelTag: "Core Next.js",
      summary:
        "В App Router КАЖДЫЙ компонент по умолчанию — **Server Component (RSC)**: он рендерится только на сервере, не попадает в JS-бандл браузера и может напрямую вызывать Go-микросервисы, gRPC, SQL и секретные переменные окружения!",
      paragraphs: [
        "Директиву `\"use client\"` ставь максимально глубоко в дереве («листья» UI) — только там, где реально нужны `useState`, `useEffect`, обработчики кликов или браузерные API (`localStorage`, Monaco Editor). Всё, что импортируется внутри файла с `\"use client\"`, автоматически становится клиентским кодом!",
        "**Фишка «Donut Pattern» (Паттерн пончика)**: если интерактивной обёртке (например, `<Modal>` или `<SidebarToggle>` с `\"use client\"`) нужно отрендерить тяжёлый Server Component с данными из Go-сервиса — НЕ импортируй его внутрь Client Component! Передай его через проп `children`: `<ClientModal><ServerOrderDetails id={id} /></ClientModal>`. Тогда `ServerOrderDetails` останется на сервере (0 КБ JS в браузер)!",
        "**Правило секретов**: переменные `GO_INTERNAL_API_URL` и `GRPC_API_KEY` доступны ТОЛЬКО в Server Components, Route Handlers и Server Actions. Никогда не вешай на секреты префикс `NEXT_PUBLIC_` — всё с `NEXT_PUBLIC_` вшивается открытым текстом в клиентский бандл!",
      ],
      codeExample: {
        filename: "app/orders/[id]/page.tsx",
        language: "typescript",
        code: `import { Suspense } from "react";
import { notFound } from "next/navigation";

// В Next.js 15/16 params и searchParams — это Promise!
export default async function OrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[a-z0-9-]+$/i.test(id)) notFound();

  return (
    <section>
      <h1>Заказ #{id}</h1>
      {/* Streaming: шапка отдаётся мгновенно, медленный Go-запрос стримится позже */}
      <Suspense fallback={<p>Загрузка позиций из Go...</p>}>
        <OrderItemsFromGo orderId={id} />
      </Suspense>
    </section>
  );
}`,
        caption: "Асинхронные params + Suspense Streaming — ключевая фишка App Router",
      },
    },
    {
      id: "next-cache-and-route-handlers",
      title: "Route Handlers (Web API), use cache и точечная инвалидация по cacheTag",
      badge: "Cache & API",
      levelTag: "Next.js 16",
      summary:
        "Route Handlers (`app/api/.../route.ts`) работают на стандартных веб-объектах `Request` и `Response` (идеальный BFF-слой перед Go!), а `use cache` + `cacheTag` + `revalidateTag` позволяют кэшировать тяжёлые ответы Go и сбрасывать кэш точечно после мутаций.",
      paragraphs: [
        "В Next.js 16 с `cacheComponents: true` кэширование стало явным: ставишь директиву `\"use cache\"` внутри функции получения данных из Go, задаёшь `cacheLife(\"minutes\")` и вешаешь теги `cacheTag(\"orders\", \"order:\" + id)`. Когда пользователь обновил заказ через Server Action или `POST /api/orders`, вызываешь `revalidateTag(\"order:\" + id)` — сбрасывается только этот заказ, а не весь сайт!",
        "Хороший Route Handler всегда: 1) валидирует `params` и тело запроса; 2) возвращает честные HTTP статусы (`200`, `201`, `400`, `404`, `409`); 3) никогда не падает с необработанным `SyntaxError` на битом JSON (`try { await req.json() } catch { return Response.json(..., { status: 400 }) }`).",
      ],
    },
  ],
};

export const nextMod1Tasks: CourseTask[] = [
  {
    id: "n1-st-search-params",
    courseId: "nextjs-go",
    moduleSlug: "next-app-router-core",
    order: 0,
    title: "Парсер async searchParams в App Router",
    subtitle: "Спокойная разминка: безопасно разбери URL-параметры Next.js с дефолтами и границами",
    difficulty: "student",
    xp: 70,
    estimatedMinutes: 8,
    levelBadge: "Студент · App Router",
    tags: ["nextjs", "searchParams", "typescript", "pagination"],
    kind: "ts-test",
    scenario:
      "В Next.js 15/16 `searchParams` приходит как `Promise<Record<string, string | string[] | undefined>>` — причём параметр может оказаться массивом (`?tag=go&tag=sql`), `undefined` или мусорной строкой (`?page=abc`). Напиши функцию `parseCatalogQuery(searchParamsPromise)`, которая аккуратно нормализует их перед отправкой в Go-бэкенд!",
    requirements: [
      "`parseCatalogQuery(input: Promise<RawSearchParams>)` (асинхронная!) возвращает `{ page, limit, sort, tags }`.",
      "`page`: целое число `>= 1` (дефолт `1`; если пришло `\"0\"`, `\"-5\"` или `\"abc\"` → `1`). Если передан массив — бери первый элемент.",
      "`limit`: целое число в диапазоне `1..100` (дефолт `20`; если `> 100` → зажми до `100`, если `< 1` или не число → `20`).",
      "`sort`: разрешены только `\"newest\" | \"price_asc\" | \"price_desc\"` (иначе дефолт `\"newest\"`).",
      "`tags`: всегда массив непустых trimmed-строк (`\"go\"` → `[\"go\"]`, `[\" go \", \"\", \"sql\"]` → `[\"go\", \"sql\"]`, `undefined` → `[]`).",
    ],
    entryFile: "solution.ts",
    language: "typescript",
    starterCode: `export type RawSearchParams = Record<string, string | string[] | undefined>;

export interface CatalogQuery {
  page: number;
  limit: number;
  sort: "newest" | "price_asc" | "price_desc";
  tags: string[];
}

export async function parseCatalogQuery(
  paramsPromise: Promise<RawSearchParams>
): Promise<CatalogQuery> {
  const raw = await paramsPromise;
  // TODO: разбери page, limit (1..100), sort и tags
  void raw;
  return { page: 1, limit: 20, sort: "newest", tags: [] };
}
`,
    tsTestCode: `import { describe, expect, test } from "bun:test";
import { parseCatalogQuery } from "./solution";

describe("parseCatalogQuery", () => {
  test("defaults on empty params", async () => {
    const res = await parseCatalogQuery(Promise.resolve({}));
    expect(res).toEqual({ page: 1, limit: 20, sort: "newest", tags: [] });
  });

  test("valid params + array tags + clamping", async () => {
    const res = await parseCatalogQuery(
      Promise.resolve({
        page: "3",
        limit: "500",
        sort: "price_desc",
        tag: [" go ", "", "grpc"],
      })
    );
    expect(res).toEqual({
      page: 3,
      limit: 100,
      sort: "price_desc",
      tags: ["go", "grpc"],
    });
  });

  test("invalid values fall back safely + single string tag", async () => {
    const res = await parseCatalogQuery(
      Promise.resolve({
        page: "-4",
        limit: "not-a-num",
        sort: "DROP TABLE",
        tag: " postgres ",
      })
    );
    expect(res).toEqual({
      page: 1,
      limit: 20,
      sort: "newest",
      tags: ["postgres"],
    });
  });
});
`,
    hints: [
      {
        level: 1,
        title: "Хелпер для первого значения",
        content: "Напиши `const first = (v: string | string[] | undefined) => Array.isArray(v) ? v[0] : v;`.",
      },
      {
        level: 2,
        title: "Парсинг page и limit",
        content:
          "`const parsedPage = Number.parseInt(first(raw.page) ?? \"\", 10); const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;`. Для `limit` добавь `Math.min(100, parsedLimit)`!",
      },
      {
        level: 3,
        title: "Нормализация raw.tag",
        content:
          "Обрати внимание: в URL ключ называется `raw.tag`! Преобразуй: `const rawTags = raw.tag === undefined ? [] : Array.isArray(raw.tag) ? raw.tag : [raw.tag];` затем `.map(s => s.trim()).filter(Boolean)`.",
      },
    ],
    solutionCode: `export type RawSearchParams = Record<string, string | string[] | undefined>;

export interface CatalogQuery {
  page: number;
  limit: number;
  sort: "newest" | "price_asc" | "price_desc";
  tags: string[];
}

const VALID_SORTS = new Set<CatalogQuery["sort"]>(["newest", "price_asc", "price_desc"]);

function firstValue(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export async function parseCatalogQuery(
  paramsPromise: Promise<RawSearchParams>
): Promise<CatalogQuery> {
  const raw = await paramsPromise;

  const p = Number.parseInt(firstValue(raw.page) ?? "", 10);
  const page = Number.isFinite(p) && p >= 1 ? p : 1;

  const l = Number.parseInt(firstValue(raw.limit) ?? "", 10);
  const limit = Number.isFinite(l) && l >= 1 ? Math.min(100, l) : 20;

  const rawSort = firstValue(raw.sort) as CatalogQuery["sort"] | undefined;
  const sort = rawSort && VALID_SORTS.has(rawSort) ? rawSort : "newest";

  const rawTags =
    raw.tag === undefined ? [] : Array.isArray(raw.tag) ? raw.tag : [raw.tag];
  const tags = rawTags.map((t) => t.trim()).filter(Boolean);

  return { page, limit, sort, tags };
}
`,
    solutionExplanation:
      "Нормализация `await searchParams` на границе Next.js защищает Go-бэкенд от `limit=999999` (DoS) и мусорных значений `sort`.",
  },
  {
    id: "n1-jr-route-handler",
    courseId: "nextjs-go",
    moduleSlug: "next-app-router-core",
    order: 0,
    title: "Next.js Route Handler (GET & PATCH на Web Request/Response)",
    subtitle: "Реализуй app/api/items/[id]/route.ts с await ctx.params и обработкой битого JSON",
    difficulty: "junior",
    xp: 100,
    estimatedMinutes: 11,
    levelBadge: "Junior · Route Handler",
    tags: ["nextjs", "route-handler", "Request", "Response"],
    kind: "ts-test",
    scenario:
      "Напиши фабрику `createItemRouteHandlers(store)` возвращающую Next.js 16 Route Handlers `{ GET, PATCH }` для динамического маршрута `/api/items/[id]`: с `await ctx.params`, безопасным парсингом JSON и правильными HTTP-статусами `200`, `400`, `404`.",
    requirements: [
      "`GET(req, { params })`: достаёт `{ id } = await params`. Если товара нет в `store` → `Response.json({ error: \"not found\" }, { status: 404 })`, иначе `Response.json(item, { status: 200 })`.",
      "`PATCH(req, { params })`: достаёт `{ id } = await params`. Если нет в `store` → `404`.",
      "Парсит JSON через `try { body = await req.json() } catch { return 400 }`.",
      "Если `body.title` не строка или пустая после `.trim()` → `400`. Иначе обновляет `item.title` в `store` и возвращает обновлённый `item` со статусом `200`.",
    ],
    entryFile: "route.ts",
    language: "typescript",
    starterCode: `export interface Item {
  id: string;
  title: string;
}

export type RouteCtx = { params: Promise<{ id: string }> };

export function createItemRouteHandlers(store: Map<string, Item>) {
  async function GET(_req: Request, ctx: RouteCtx): Promise<Response> {
    // TODO: await ctx.params -> 404 или 200 JSON
    void store;
    void ctx;
    return Response.json({ error: "not implemented" }, { status: 501 });
  }

  async function PATCH(req: Request, ctx: RouteCtx): Promise<Response> {
    // TODO: await ctx.params -> проверка наличия -> try/catch req.json() -> валидация title -> update
    void req;
    void ctx;
    return Response.json({ error: "not implemented" }, { status: 501 });
  }

  return { GET, PATCH };
}
`,
    tsTestCode: `import { describe, expect, test } from "bun:test";
import { createItemRouteHandlers, type Item } from "./route";

describe("Next.js Item Route Handlers", () => {
  test("GET returns 200 for existing and 404 for missing", async () => {
    const store = new Map<string, Item>([["1", { id: "1", title: "Go Book" }]]);
    const { GET } = createItemRouteHandlers(store);

    const ok = await GET(new Request("http://localhost/api/items/1"), {
      params: Promise.resolve({ id: "1" }),
    });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ id: "1", title: "Go Book" });

    const miss = await GET(new Request("http://localhost/api/items/999"), {
      params: Promise.resolve({ id: "999" }),
    });
    expect(miss.status).toBe(404);
  });

  test("PATCH updates valid title and rejects broken/empty JSON", async () => {
    const store = new Map<string, Item>([["1", { id: "1", title: "Old" }]]);
    const { PATCH } = createItemRouteHandlers(store);

    const badJson = await PATCH(
      new Request("http://localhost/api/items/1", { method: "PATCH", body: "{broken" }),
      { params: Promise.resolve({ id: "1" }) }
    );
    expect(badJson.status).toBe(400);

    const emptyTitle = await PATCH(
      new Request("http://localhost/api/items/1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "   " }),
      }),
      { params: Promise.resolve({ id: "1" }) }
    );
    expect(emptyTitle.status).toBe(400);

    const ok = await PATCH(
      new Request("http://localhost/api/items/1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "  New Title  " }),
      }),
      { params: Promise.resolve({ id: "1" }) }
    );
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ id: "1", title: "New Title" });
    expect(store.get("1")?.title).toBe("New Title");
  });
});
`,
    hints: [
      {
        level: 1,
        title: "Асинхронные params",
        content: "В начале обоих хендлеров делай `const { id } = await ctx.params;`.",
      },
      {
        level: 2,
        title: "Безопасный JSON",
        content: "Оберни `await req.json()` в `try/catch` и при ошибке верни `Response.json({ error: \"invalid json\" }, { status: 400 })`.",
      },
      {
        level: 3,
        title: "Обновление title",
        content: "Проверь `typeof body?.title === \"string\"`, сделай `const title = body.title.trim()`, если пустой — `400`, иначе сохрани `{ ...existing, title }` в `store`.",
      },
    ],
    solutionCode: `export interface Item {
  id: string;
  title: string;
}

export type RouteCtx = { params: Promise<{ id: string }> };

export function createItemRouteHandlers(store: Map<string, Item>) {
  async function GET(_req: Request, ctx: RouteCtx): Promise<Response> {
    const { id } = await ctx.params;
    const item = store.get(id);
    if (!item) {
      return Response.json({ error: "not found" }, { status: 404 });
    }
    return Response.json(item, { status: 200 });
  }

  async function PATCH(req: Request, ctx: RouteCtx): Promise<Response> {
    const { id } = await ctx.params;
    const existing = store.get(id);
    if (!existing) {
      return Response.json({ error: "not found" }, { status: 404 });
    }

    let body: { title?: unknown };
    try {
      body = (await req.json()) as { title?: unknown };
    } catch {
      return Response.json({ error: "invalid json" }, { status: 400 });
    }

    if (typeof body?.title !== "string" || !body.title.trim()) {
      return Response.json({ error: "title is required" }, { status: 400 });
    }

    const updated: Item = { ...existing, title: body.title.trim() };
    store.set(id, updated);
    return Response.json(updated, { status: 200 });
  }

  return { GET, PATCH };
}
`,
    solutionExplanation:
      "Чистый Next.js 16 Route Handler на стандартных Web `Request`/`Response` — легко тестируется без запуска HTTP-сервера.",
  },
  {
    id: "n1-md-cache-tag-invalidator",
    courseId: "nextjs-go",
    moduleSlug: "next-app-router-core",
    order: 0,
    title: "Точечная инвалидация кэша Next.js (cacheTag / revalidateTag)",
    subtitle: "Спроектируй систему тегов для заказов и сбрасывай кэш без лишних промахов",
    difficulty: "middle",
    xp: 140,
    estimatedMinutes: 12,
    levelBadge: "Middle · Caching",
    tags: ["nextjs", "cacheTag", "revalidateTag", "architecture"],
    kind: "ts-test",
    scenario:
      "Твой Next.js кэширует ответы Go-сервиса с помощью `cacheTag`: список всех заказов (`orders:all`), заказы пользователя (`user:{userId}:orders`) и карточку конкретного заказа (`order:{orderId}`). Реализуй объект `CacheTags` и функцию `invalidateOrderChange(event, revalidateTag)`, которая дёргает ровно минимальный набор нужных тегов без дубликатов!",
    requirements: [
      "`CacheTags.allOrders()` → `\"orders:all\"`, `CacheTags.userOrders(uid)` → `\"user:${uid}:orders\"`, `CacheTags.order(id)` → `\"order:${id}\"`.",
      "`invalidateOrderChange(event, revalidateFn)`: при `type === \"created\"` инвалидирует `orders:all` и `user:{userId}:orders`.",
      "При `type === \"updated\"` инвалидирует `order:{orderId}` и `user:{userId}:orders` (если `statusChanged === true` — дополнительно `orders:all`).",
      "При `type === \"deleted\"` инвалидирует все три тега: `order:{orderId}`, `user:{userId}:orders`, `orders:all`.",
      "Каждый тег должен передаваться в `revalidateFn` строго 1 раз (без дубликатов) и возвращаться списком `string[]`.",
    ],
    entryFile: "solution.ts",
    language: "typescript",
    starterCode: `export const CacheTags = {
  allOrders: () => "orders:all",
  userOrders: (userId: string) => \`user:\${userId}:orders\`,
  order: (orderId: string) => \`order:\${orderId}\`,
};

export type OrderMutationEvent =
  | { type: "created"; orderId: string; userId: string }
  | { type: "updated"; orderId: string; userId: string; statusChanged: boolean }
  | { type: "deleted"; orderId: string; userId: string };

export function invalidateOrderChange(
  event: OrderMutationEvent,
  revalidateTag: (tag: string) => void
): string[] {
  // TODO: собери нужные теги по event.type, вызови revalidateTag для каждого и верни список
  void event;
  void revalidateTag;
  return [];
}
`,
    tsTestCode: `import { describe, expect, test } from "bun:test";
import { CacheTags, invalidateOrderChange } from "./solution";

describe("invalidateOrderChange", () => {
  test("created invalidates allOrders + userOrders only", () => {
    const called: string[] = [];
    const tags = invalidateOrderChange(
      { type: "created", orderId: "o1", userId: "u7" },
      (t) => called.push(t)
    );
    expect(new Set(tags)).toEqual(new Set([CacheTags.allOrders(), CacheTags.userOrders("u7")]));
    expect(called.length).toBe(2);
  });

  test("updated without status change skips allOrders", () => {
    const called: string[] = [];
    const tags = invalidateOrderChange(
      { type: "updated", orderId: "o1", userId: "u7", statusChanged: false },
      (t) => called.push(t)
    );
    expect(new Set(tags)).toEqual(new Set([CacheTags.order("o1"), CacheTags.userOrders("u7")]));
    expect(called.length).toBe(2);
  });

  test("updated with status change + deleted invalidate all 3", () => {
    const c1: string[] = [];
    invalidateOrderChange(
      { type: "updated", orderId: "o2", userId: "u9", statusChanged: true },
      (t) => c1.push(t)
    );
    expect(new Set(c1)).toEqual(new Set(["order:o2", "user:u9:orders", "orders:all"]));

    const c2: string[] = [];
    invalidateOrderChange(
      { type: "deleted", orderId: "o3", userId: "u9" },
      (t) => c2.push(t)
    );
    expect(new Set(c2)).toEqual(new Set(["order:o3", "user:u9:orders", "orders:all"]));
  });
});
`,
    hints: [
      {
        level: 1,
        title: "Используй Set<string>",
        content: "Складывай теги в `const tags = new Set<string>()` — так дубликаты исключены автоматически.",
      },
      {
        level: 2,
        title: "Switch по event.type",
        content: "TypeScript сузит дискриминированный союз `OrderMutationEvent` внутри `switch (event.type)` — в ветке `\"updated\"` будет доступно `event.statusChanged`!",
      },
      {
        level: 3,
        title: "Вызов revalidateTag",
        content: "`for (const t of tags) revalidateTag(t); return Array.from(tags);`.",
      },
    ],
    solutionCode: `export const CacheTags = {
  allOrders: () => "orders:all",
  userOrders: (userId: string) => \`user:\${userId}:orders\`,
  order: (orderId: string) => \`order:\${orderId}\`,
};

export type OrderMutationEvent =
  | { type: "created"; orderId: string; userId: string }
  | { type: "updated"; orderId: string; userId: string; statusChanged: boolean }
  | { type: "deleted"; orderId: string; userId: string };

export function invalidateOrderChange(
  event: OrderMutationEvent,
  revalidateTag: (tag: string) => void
): string[] {
  const tags = new Set<string>();

  switch (event.type) {
    case "created":
      tags.add(CacheTags.allOrders());
      tags.add(CacheTags.userOrders(event.userId));
      break;
    case "updated":
      tags.add(CacheTags.order(event.orderId));
      tags.add(CacheTags.userOrders(event.userId));
      if (event.statusChanged) {
        tags.add(CacheTags.allOrders());
      }
      break;
    case "deleted":
      tags.add(CacheTags.order(event.orderId));
      tags.add(CacheTags.userOrders(event.userId));
      tags.add(CacheTags.allOrders());
      break;
  }

  const list = Array.from(tags);
  for (const tag of list) {
    revalidateTag(tag);
  }
  return list;
}
`,
    solutionExplanation:
      "Единая фабрика `CacheTags` гарантирует, что имена тегов в `cacheTag(...)` и `revalidateTag(...)` никогда не разойдутся из-за опечатки.",
  },
];

// ============================================================================
// NEXT MODULE 2: ZOD MASTERY
// ============================================================================
export const nextMod2Zod: CourseModule = {
  slug: "next-zod-validation",
  courseId: "nextjs-go",
  order: 2,
  title: "Next.js + Go · Модуль 2: Zod Мастерство (Формы, Env, oneof и Actions)",
  shortTitle: "Zod Валидация",
  subtitle: "safeParse, z.infer, z.coerce, discriminatedUnion (пара к Proto oneof), refine и FormData",
  description:
    "TypeScript исчезает в рантайме! Zod — это железный барьер валидации на входе в Next.js Route Handlers, Server Actions и ответах от Go-бэкенда. Пишем реальный код с `import { z } from 'zod'` и прогоняем через настоящий `bun test`.",
  accent: "crimson",
  icon: "layers",
  estimatedHours: "3–4 часа",
  skills: [
    "z.object & safeParse",
    "z.infer<typeof Schema>",
    "z.coerce (Env & FormData)",
    "z.discriminatedUnion",
    ".refine() кросс-поля",
    "flatten().fieldErrors",
  ],
  theory: [
    {
      id: "next-zod-patterns",
      title: "Почему Zod + Next.js + Go — идеальная тройка",
      badge: "Zod v4",
      levelTag: "Runtime Safety",
      summary:
        "TypeScript проверяет типы только при компиляции, но JSON из браузера, `FormData`, `process.env` и ответы внешних API могут прийти битыми. Zod валидирует данные в рантайме и даёт 100% точный TS-тип через `z.infer`!",
      paragraphs: [
        "**Никогда не используй `.parse()` в обработчике формы**, если не хочешь ловить исключения в `try/catch`! Идиоматичный способ — **`const res = Schema.safeParse(input)`**: если `!res.success`, у тебя сразу есть `res.error.flatten().fieldErrors` (`Record<string, string[]>`) — готовый объект ошибок для подсветки каждого поля формы!",
        "**`z.coerce.number()`** — спасение для `FormData` и `process.env`, где ВСЕ значения приходят как `string` (`\"5432\"` → `5432`).",
        "**`z.discriminatedUnion(\"method\", [...])`** — идеальное зеркало для Protobuf `oneof`! Вместо кучи опциональных полей (`cardToken?`, `phone?`, `walletAddr?`), где можно передать всё сразу или ничего, Zod строго требует ровно один валидный вариант по полю-дискриминатору.",
        "**`.refine()`** проверяет связи между несколькими полями (например `minPrice <= maxPrice` или `password === confirmPassword`) и позволяет привязать ошибку к конкретному полю через `path: [\"maxPrice\"]`!",
      ],
      codeExample: {
        filename: "schemas.ts",
        language: "typescript",
        code: `import { z } from "zod";

// 1. Fail-fast валидация env при старте Next.js
export const EnvSchema = z.object({
  GO_API_URL: z.string().url(),
  GO_GRPC_PORT: z.coerce.number().int().min(1).max(65535),
  TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
});

// 2. Зеркало для Protobuf oneof payment_method!
export const PaymentMethodSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("card"), cardToken: z.string().min(8) }),
  z.object({ kind: z.literal("sbp"), phone: z.string().regex(/^\\+7\\d{10}$/) }),
]);

export type PaymentMethod = z.infer<typeof PaymentMethodSchema>;`,
        caption: "Валидация env через z.coerce и полиморфный discriminatedUnion под Protobuf oneof",
      },
    },
  ],
};

export const nextMod2Tasks: CourseTask[] = [
  {
    id: "n2-st-zod-register",
    courseId: "nextjs-go",
    moduleSlug: "next-zod-validation",
    order: 0,
    title: "Первая Zod-схема: Регистрация + safeParse + fieldErrors",
    subtitle: "Спокойный старт с настоящим import { z } from 'zod': email, trim, age >= 18 и default",
    difficulty: "student",
    xp: 75,
    estimatedMinutes: 8,
    levelBadge: "Студент · Zod",
    tags: ["zod", "safeParse", "validation", "typescript"],
    kind: "ts-test",
    scenario:
      "Создай `RegisterSchema` на настоящем `zod` и функцию `validateRegister(input)` для формы регистрации в Next.js: валидируем `email`, `name` (обрезая пробелы через `.trim()`, минимум 2 символа), `age` (целое число `>= 18`) и опциональную `role` со значением по умолчанию `\"user\"`.",
    requirements: [
      "`RegisterSchema`: `email: z.string().trim().email()`, `name: z.string().trim().min(2)`, `age: z.number().int().min(18)`, `role: z.enum([\"user\", \"admin\"]).default(\"user\")`.",
      "`validateRegister(input: unknown)`: вызывает `RegisterSchema.safeParse(input)`.",
      "При успехе возвращает `{ ok: true, data }`.",
      "При ошибке возвращает `{ ok: false, fieldErrors: parsed.error.flatten().fieldErrors }`.",
    ],
    entryFile: "solution.ts",
    language: "typescript",
    starterCode: `import { z } from "zod";

export const RegisterSchema = z.object({
  // TODO: email, name (trim + min 2), age (int >= 18), role (default "user")
});

export type RegisterInput = z.infer<typeof RegisterSchema>;

export function validateRegister(input: unknown) {
  // TODO: safeParse -> { ok: true, data } или { ok: false, fieldErrors }
  void input;
  return { ok: false as const, fieldErrors: {} as Record<string, string[] | undefined> };
}
`,
    tsTestCode: `import { describe, expect, test } from "bun:test";
import { validateRegister } from "./solution";

describe("validateRegister with Zod", () => {
  test("valid payload with trim and default role", () => {
    const res = validateRegister({
      email: "  gopher@go.dev  ",
      name: "  Алиса  ",
      age: 24,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data).toEqual({
        email: "gopher@go.dev",
        name: "Алиса",
        age: 24,
        role: "user",
      });
    }
  });

  test("invalid fields return structured fieldErrors", () => {
    const res = validateRegister({ email: "not-email", name: "A", age: 15 });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.fieldErrors.email?.length).toBeGreaterThan(0);
      expect(res.fieldErrors.name?.length).toBeGreaterThan(0);
      expect(res.fieldErrors.age?.length).toBeGreaterThan(0);
    }
  });
});
`,
    hints: [
      {
        level: 1,
        title: "Определение RegisterSchema",
        content:
          "`email: z.string().trim().email()`, `name: z.string().trim().min(2)`, `age: z.number().int().min(18)`, `role: z.enum([\"user\", \"admin\"]).default(\"user\")`.",
      },
      {
        level: 2,
        title: "safeParse без try/catch",
        content: "`const parsed = RegisterSchema.safeParse(input); if (!parsed.success) { return { ok: false as const, fieldErrors: parsed.error.flatten().fieldErrors }; }`.",
      },
      {
        level: 3,
        title: "Успешная ветка",
        content: "`return { ok: true as const, data: parsed.data };`.",
      },
    ],
    solutionCode: `import { z } from "zod";

export const RegisterSchema = z.object({
  email: z.string().trim().email(),
  name: z.string().trim().min(2),
  age: z.number().int().min(18),
  role: z.enum(["user", "admin"]).default("user"),
});

export type RegisterInput = z.infer<typeof RegisterSchema>;

export function validateRegister(input: unknown) {
  const parsed = RegisterSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false as const,
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }
  return {
    ok: true as const,
    data: parsed.data,
  };
}
`,
    solutionExplanation:
      "`safeParse` + `error.flatten().fieldErrors` — стандарт для валидации форм и API в Next.js без бросания неконтролируемых исключений.",
  },
  {
    id: "n2-jr-zod-env-coerce",
    courseId: "nextjs-go",
    moduleSlug: "next-zod-validation",
    order: 0,
    title: "Валидация process.env с z.coerce для связки Next.js → Go",
    subtitle: "Fail-fast конфигурация: GO_API_URL, порт gRPC (1..65535), NODE_ENV и таймаут",
    difficulty: "junior",
    xp: 95,
    estimatedMinutes: 9,
    levelBadge: "Junior · Env + Zod",
    tags: ["zod", "z.coerce", "env", "nextjs"],
    kind: "ts-test",
    scenario:
      "В `process.env` все значения — строки! Чтобы Next.js не падал в рантайме из-за забытого `GO_API_URL` или кривого порта, напиши `parseServerEnv(rawEnv)` на базе `z.coerce`.",
    requirements: [
      "`GO_API_URL`: валидный URL (`z.string().url()`).",
      "`GO_GRPC_PORT`: целое число `1..65535` через `z.coerce.number().int().min(1).max(65535)`.",
      "`NODE_ENV`: `z.enum([\"development\", \"test\", \"production\"]).default(\"development\")`.",
      "`REQUEST_TIMEOUT_MS`: целое `>= 100` через `z.coerce.number().int().min(100).default(5000)`.",
      "`parseServerEnv(rawEnv)` при успехе возвращает типизированный объект, а при ошибке кидает `Error` со списком проблемных переменных!",
    ],
    entryFile: "env.ts",
    language: "typescript",
    starterCode: `import { z } from "zod";

export const ServerEnvSchema = z.object({
  // TODO: GO_API_URL, GO_GRPC_PORT, NODE_ENV, REQUEST_TIMEOUT_MS
});

export type ServerEnv = z.infer<typeof ServerEnvSchema>;

export function parseServerEnv(raw: Record<string, string | undefined>): ServerEnv {
  // TODO: распарси raw и при ошибке кинь понятный Error с именами полей
  void raw;
  throw new Error("not implemented");
}
`,
    tsTestCode: `import { describe, expect, test } from "bun:test";
import { parseServerEnv } from "./env";

describe("parseServerEnv", () => {
  test("coerces strings and applies defaults", () => {
    const env = parseServerEnv({
      GO_API_URL: "http://go-backend:8080",
      GO_GRPC_PORT: "50051",
    });
    expect(env).toEqual({
      GO_API_URL: "http://go-backend:8080",
      GO_GRPC_PORT: 50051,
      NODE_ENV: "development",
      REQUEST_TIMEOUT_MS: 5000,
    });
  });

  test("rejects invalid port or missing GO_API_URL", () => {
    expect(() =>
      parseServerEnv({ GO_API_URL: "not-url", GO_GRPC_PORT: "99999" })
    ).toThrow();
  });
});
`,
    hints: [
      {
        level: 1,
        title: "z.coerce.number()",
        content: "Для `GO_GRPC_PORT` пиши `z.coerce.number().int().min(1).max(65535)` — строка `\"50051\"` сама превратится в число `50051`!",
      },
      {
        level: 2,
        title: "Дефолт для REQUEST_TIMEOUT_MS",
        content: "Если `raw.REQUEST_TIMEOUT_MS` равен `undefined`, `z.coerce.number().int().min(100).default(5000)` аккуратно подставит `5000` (подсказка: в Zod v4 `z.coerce.number()` превращает `undefined` в `NaN`, если `.default()` стоит ПОСЛЕ `coerce` — поэтому лучше обернуть `z.preprocess((v) => (v === undefined || v === \"\" ? undefined : v), z.coerce.number().int().min(100).default(5000))` или `z.union([z.undefined(), z.coerce.number()...])`!).",
      },
      {
        level: 3,
        title: "Аккуратный дефолт в Zod v4",
        content:
          "Используй `z.preprocess((v) => (v === undefined || v === \"\" ? 5000 : v), z.coerce.number().int().min(100))` — работает железно в любой версии Zod!",
      },
    ],
    solutionCode: `import { z } from "zod";

export const ServerEnvSchema = z.object({
  GO_API_URL: z.string().url(),
  GO_GRPC_PORT: z.coerce.number().int().min(1).max(65535),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  REQUEST_TIMEOUT_MS: z.preprocess(
    (v) => (v === undefined || v === "" ? 5000 : v),
    z.coerce.number().int().min(100)
  ),
});

export type ServerEnv = z.infer<typeof ServerEnvSchema>;

export function parseServerEnv(raw: Record<string, string | undefined>): ServerEnv {
  const parsed = ServerEnvSchema.safeParse(raw);
  if (!parsed.success) {
    const keys = Object.keys(parsed.error.flatten().fieldErrors).join(", ");
    throw new Error(\`Invalid server env: \${keys}\`);
  }
  return parsed.data;
}
`,
    solutionExplanation:
      "`z.preprocess` перед `z.coerce.number()` предотвращает известную ловушку с `Number(undefined) === NaN` и делает конфиг Next.js fail-fast при старте.",
  },
  {
    id: "n2-jrp-zod-oneof-refine",
    courseId: "nextjs-go",
    moduleSlug: "next-zod-validation",
    order: 0,
    title: "Zod discriminatedUnion (пара к Proto oneof) + .refine()",
    subtitle: "Опиши полиморфный платёж (card / sbp) и кросс-полевую проверку фильтра цен",
    difficulty: "junior-plus",
    xp: 120,
    estimatedMinutes: 12,
    levelBadge: "Junior+ · Zod oneof",
    tags: ["zod", "discriminatedUnion", "refine", "protobuf-oneof"],
    kind: "ts-test",
    scenario:
      "В Go у нас в `.proto` есть `oneof payment_method` (`card` или `sbp`). Создай зеркальную Zod-схему `CreatePaymentSchema` через `z.discriminatedUnion(\"method\", [...])`, ПЛЮС схему фильтра `PriceRangeSchema` с кросс-полевой проверкой `.refine()` (`minPrice <= maxPrice`)!",
    requirements: [
      "`PaymentMethodSchema = z.discriminatedUnion(\"method\", [ ... ])`: вариант `\"card\"` требует `cardToken: z.string().min(8)`, вариант `\"sbp\"` требует `phone: z.string().regex(/^\\+7\\d{10}$/)`.",
      "`CreatePaymentSchema`: `amountMinor: z.number().int().positive()`, `currency: z.enum([\"RUB\", \"USD\"])`, `payment: PaymentMethodSchema`.",
      "`PriceRangeSchema`: `minPrice: z.number().int().min(0).optional()`, `maxPrice: z.number().int().min(0).optional()` с `.refine(...)`: если заданы оба, `minPrice <= maxPrice` (иначе ошибка на `path: [\"maxPrice\"]`)!",
    ],
    entryFile: "solution.ts",
    language: "typescript",
    starterCode: `import { z } from "zod";

export const PaymentMethodSchema = z.discriminatedUnion("method", [
  // TODO: card (cardToken >= 8) и sbp (phone /^\\+7\\d{10}$/)
  z.object({ method: z.literal("card"), cardToken: z.string() }),
]);

export const CreatePaymentSchema = z.object({
  amountMinor: z.number(),
  currency: z.string(),
  payment: PaymentMethodSchema,
});

export const PriceRangeSchema = z.object({
  minPrice: z.number().int().min(0).optional(),
  maxPrice: z.number().int().min(0).optional(),
});
`,
    tsTestCode: `import { describe, expect, test } from "bun:test";
import { CreatePaymentSchema, PriceRangeSchema } from "./solution";

describe("Zod discriminatedUnion + refine", () => {
  test("accepts valid card and sbp payments", () => {
    expect(
      CreatePaymentSchema.safeParse({
        amountMinor: 5000,
        currency: "RUB",
        payment: { method: "card", cardToken: "tok_12345678" },
      }).success
    ).toBe(true);

    expect(
      CreatePaymentSchema.safeParse({
        amountMinor: 1200,
        currency: "USD",
        payment: { method: "sbp", phone: "+79991234567" },
      }).success
    ).toBe(true);
  });

  test("rejects bad card token, bad phone, zero amount, or unknown method", () => {
    expect(
      CreatePaymentSchema.safeParse({
        amountMinor: 0,
        currency: "RUB",
        payment: { method: "card", cardToken: "tok_12345678" },
      }).success
    ).toBe(false);

    expect(
      CreatePaymentSchema.safeParse({
        amountMinor: 100,
        currency: "RUB",
        payment: { method: "sbp", phone: "89991234567" },
      }).success
    ).toBe(false);

    expect(
      CreatePaymentSchema.safeParse({
        amountMinor: 100,
        currency: "EUR",
        payment: { method: "card", cardToken: "tok_12345678" },
      }).success
    ).toBe(false);
  });

  test("PriceRangeSchema enforces minPrice <= maxPrice on maxPrice path", () => {
    expect(PriceRangeSchema.safeParse({ minPrice: 100, maxPrice: 500 }).success).toBe(true);
    expect(PriceRangeSchema.safeParse({ minPrice: 500 }).success).toBe(true);

    const bad = PriceRangeSchema.safeParse({ minPrice: 1000, maxPrice: 200 });
    expect(bad.success).toBe(false);
    if (!bad.success) {
      expect(bad.error.flatten().fieldErrors.maxPrice?.length).toBeGreaterThan(0);
    }
  });
});
`,
    hints: [
      {
        level: 1,
        title: "Варианты PaymentMethodSchema",
        content:
          "В массив `discriminatedUnion` положи два `z.object`: `{ method: z.literal(\"card\"), cardToken: z.string().min(8) }` и `{ method: z.literal(\"sbp\"), phone: z.string().regex(/^\\+7\\d{10}$/) }`.",
      },
      {
        level: 2,
        title: "Поля CreatePaymentSchema",
        content: "`amountMinor: z.number().int().positive()`, `currency: z.enum([\"RUB\", \"USD\"])`.",
      },
      {
        level: 3,
        title: ".refine() с path",
        content:
          "`.refine((d) => d.minPrice === undefined || d.maxPrice === undefined || d.minPrice <= d.maxPrice, { message: \"maxPrice must be >= minPrice\", path: [\"maxPrice\"] })`.",
      },
    ],
    solutionCode: `import { z } from "zod";

export const PaymentMethodSchema = z.discriminatedUnion("method", [
  z.object({
    method: z.literal("card"),
    cardToken: z.string().min(8),
  }),
  z.object({
    method: z.literal("sbp"),
    phone: z.string().regex(/^\\+7\\d{10}$/),
  }),
]);

export const CreatePaymentSchema = z.object({
  amountMinor: z.number().int().positive(),
  currency: z.enum(["RUB", "USD"]),
  payment: PaymentMethodSchema,
});

export const PriceRangeSchema = z
  .object({
    minPrice: z.number().int().min(0).optional(),
    maxPrice: z.number().int().min(0).optional(),
  })
  .refine(
    (d) =>
      d.minPrice === undefined ||
      d.maxPrice === undefined ||
      d.minPrice <= d.maxPrice,
    {
      message: "maxPrice must be >= minPrice",
      path: ["maxPrice"],
    }
  );
`,
    solutionExplanation:
      "`z.discriminatedUnion` проверяет полиморфные структуры за O(1) по полю `method` и идеально ложится на Protobuf `oneof` при отправке в Go.",
  },
  {
    id: "n2-md-server-action-formdata",
    courseId: "nextjs-go",
    moduleSlug: "next-zod-validation",
    order: 0,
    title: "Next.js Server Action + FormData + Zod → Go Backend",
    subtitle: "Напиши типизированный createOrderAction с парсингом FormData и возвратом ActionState",
    difficulty: "middle",
    xp: 150,
    estimatedMinutes: 14,
    levelBadge: "Middle · Server Action",
    tags: ["nextjs", "server-actions", "FormData", "zod"],
    kind: "ts-test",
    scenario:
      "В Next.js `useActionState` передаёт в Server Action объект `FormData` (где все поля — строки!). Реализуй `createOrderAction(formData, sendToGo)`: распарси `FormData` через Zod (`sku`, `qty` от 1 до 50 через `z.coerce`, `express` чекбокс `\"on\"` → `boolean`), при ошибке верни `{ ok: false, fieldErrors }`, а при успехе отправь чистый DTO в `sendToGo` и верни `{ ok: true, orderId }`!",
    requirements: [
      "Извлеки из `FormData` поля `sku`, `qty`, `express` (`formData.get(...)`).",
      "`sku`: непустая trimmed строка длиной `>= 3`.",
      "`qty`: целое число `1..50` (через `z.coerce.number()`).",
      "`express`: `true` если `formData.get(\"express\") === \"on\"` или `\"true\"`, иначе `false`.",
      "Если валидация упала — НЕ вызывай `sendToGo`, верни `{ ok: false, fieldErrors }`.",
      "Если `sendToGo` бросил ошибку — поймай её и верни `{ ok: false, formError: err.message }` (Server Action не должен ронять страницу белым экраном!).",
    ],
    entryFile: "action.ts",
    language: "typescript",
    starterCode: `import { z } from "zod";

export interface OrderDTO {
  sku: string;
  qty: number;
  express: boolean;
}

export type ActionState =
  | { ok: true; orderId: string }
  | { ok: false; fieldErrors?: Record<string, string[] | undefined>; formError?: string };

export async function createOrderAction(
  formData: FormData,
  sendToGo: (dto: OrderDTO) => Promise<{ id: string }>
): Promise<ActionState> {
  void z;
  void formData;
  void sendToGo;
  // TODO: валидация FormData через Zod + вызов sendToGo + безопасный catch
  return { ok: false, formError: "not implemented" };
}
`,
    tsTestCode: `import { describe, expect, test } from "bun:test";
import { createOrderAction, type OrderDTO } from "./action";

describe("createOrderAction", () => {
  test("parses FormData and calls Go backend on valid input", async () => {
    const fd = new FormData();
    fd.set("sku", "  GO-BOOK-1  ");
    fd.set("qty", "3");
    fd.set("express", "on");

    let sent: OrderDTO | null = null;
    const res = await createOrderAction(fd, async (dto) => {
      sent = dto;
      return { id: "ord-777" };
    });

    expect(res).toEqual({ ok: true, orderId: "ord-777" });
    expect(sent).toEqual({ sku: "GO-BOOK-1", qty: 3, express: true });
  });

  test("returns fieldErrors and skips Go call on invalid FormData", async () => {
    const fd = new FormData();
    fd.set("sku", "a");
    fd.set("qty", "999");

    let called = false;
    const res = await createOrderAction(fd, async () => {
      called = true;
      return { id: "never" };
    });

    expect(called).toBe(false);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.fieldErrors?.sku?.length).toBeGreaterThan(0);
      expect(res.fieldErrors?.qty?.length).toBeGreaterThan(0);
    }
  });

  test("catches Go backend error cleanly into formError", async () => {
    const fd = new FormData();
    fd.set("sku", "SKU-100");
    fd.set("qty", "2");

    const res = await createOrderAction(fd, async () => {
      throw new Error("out of stock");
    });
    expect(res).toEqual({ ok: false, formError: "out of stock" });
  });
});
`,
    hints: [
      {
        level: 1,
        title: "Достань сырые поля из FormData",
        content:
          "`const raw = { sku: String(formData.get(\"sku\") ?? \"\"), qty: formData.get(\"qty\"), express: formData.get(\"express\") === \"on\" || formData.get(\"express\") === \"true\" };`.",
      },
      {
        level: 2,
        title: "Zod схема",
        content:
          "`const OrderFormSchema = z.object({ sku: z.string().trim().min(3), qty: z.coerce.number().int().min(1).max(50), express: z.boolean() });`.",
      },
      {
        level: 3,
        title: "try/catch вокруг sendToGo",
        content:
          "Оберни `const created = await sendToGo(parsed.data); return { ok: true, orderId: created.id };` в `try/catch` и верни `{ ok: false, formError: err instanceof Error ? err.message : \"unknown error\" }`.",
      },
    ],
    solutionCode: `import { z } from "zod";

export interface OrderDTO {
  sku: string;
  qty: number;
  express: boolean;
}

export type ActionState =
  | { ok: true; orderId: string }
  | { ok: false; fieldErrors?: Record<string, string[] | undefined>; formError?: string };

const OrderFormSchema = z.object({
  sku: z.string().trim().min(3),
  qty: z.coerce.number().int().min(1).max(50),
  express: z.boolean(),
});

export async function createOrderAction(
  formData: FormData,
  sendToGo: (dto: OrderDTO) => Promise<{ id: string }>
): Promise<ActionState> {
  const raw = {
    sku: String(formData.get("sku") ?? ""),
    qty: formData.get("qty"),
    express: formData.get("express") === "on" || formData.get("express") === "true",
  };

  const parsed = OrderFormSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const created = await sendToGo(parsed.data);
    return { ok: true, orderId: created.id };
  } catch (err) {
    return {
      ok: false,
      formError: err instanceof Error ? err.message : "Backend error",
    };
  }
}
`,
    solutionExplanation:
      "Ожидаемые ошибки в Next.js Server Actions всегда возвращаются как типизированный `ActionState`, а не пробрасываются исключением в Error Boundary.",
  },
];
