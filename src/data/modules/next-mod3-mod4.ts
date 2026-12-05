import type { CourseModule, CourseTask } from "@/types/course";

export const nextMod3Bff: CourseModule = {
  slug: "next-go-bff",
  courseId: "nextjs-go",
  order: 3,
  title: "Next.js + Go · Модуль 3: BFF-слой (HTTP, Cookies, Таймауты, Агрегация)",
  shortTitle: "Next.js BFF → Go",
  subtitle: "Backend-for-Frontend: AbortSignal.timeout, Cookie → Bearer JWT, x-request-id и Graceful Degradation",
  description:
    "Как правильно соединить Next.js с Go-микросервисами в продакшне: почему браузер ходит в Next.js, а Next.js — в Go; защищаем каждый fetch таймаутом и Zod-валидацией ответа; перекладываем httpOnly cookie в Bearer JWT; агрегируем несколько Go-сервисов через Promise.allSettled.",
  accent: "crimson",
  icon: "globe",
  estimatedHours: "3–4 часа",
  skills: [
    "BFF Architecture",
    "AbortSignal.timeout",
    "Zod Response Validation",
    "Cookie → Bearer Proxy",
    "Promise.allSettled Degradation",
    "x-request-id Tracing",
  ],
  theory: [
    {
      id: "next-bff-architecture",
      title: "Архитектура BFF: Next.js как защитный фасад перед Go-микросервисами",
      badge: "BFF Pattern",
      levelTag: "Production",
      summary:
        "Браузер НИКОГДА не должен знать про внутренние адреса Go-сервисов (`http://wallet-svc:8080`, `grpc://orders:50051`) и не должен хранить JWT в `localStorage` (уязвимо к XSS!). Next.js выступает BFF-прослойкой.",
      paragraphs: [
        "**Схема безопасности Cookie → Bearer**: браузер хранит сессию в `httpOnly; Secure; SameSite=Lax` cookie. Когда приходит запрос в Next.js Route Handler / RSC, сервер Next.js читает cookie, извлекает токен и отправляет его в Go-сервис в заголовке `Authorization: Bearer <token>` + пробрасывает `x-request-id` для сквозного трейсинга в логах `slog`!",
        "**Защита от каскадных зависаний**: каждый `fetch` из Next.js в Go ОБЯЗАН иметь `signal: AbortSignal.timeout(3000)`! Если Go-сервис повис на блокировке Postgres, Next.js быстро вернёт `504 Gateway Timeout`, а не повесит все воркеры Node/Bun.",
        "**Graceful Degradation через `Promise.allSettled`**: если страница дашборда тянет `user` (критично), `wallet` (критично) и `recommendations` (некритично) из 3 Go-сервисов — запускай их параллельно через `Promise.allSettled`. Если сервис рекомендаций упал, пользователь всё равно увидит свой профиль и баланс с флагом `degraded: true`!",
      ],
      codeExample: {
        filename: "lib/go-client.ts",
        language: "typescript",
        code: `import type { z } from "zod";

export async function callGoJSON<T>(
  url: string,
  schema: z.ZodType<T>,
  opts: { token?: string; requestId: string; timeoutMs?: number }
): Promise<T> {
  const res = await fetch(url, {
    headers: {
      Accept: "application/json",
      "x-request-id": opts.requestId,
      ...(opts.token ? { Authorization: \`Bearer \${opts.token}\` } : {}),
    },
    signal: AbortSignal.timeout(opts.timeoutMs ?? 4000),
  });
  if (!res.ok) {
    throw new Error(\`Go upstream \${res.status}\`);
  }
  const json = await res.json();
  return schema.parse(json); // защита от расхождения контракта Go <-> Next.js!
}`,
        caption: "Типизированный BFF-клиент с таймаутом, пробросом Request-ID и Zod-валидацией ответа Go",
      },
    },
  ],
};

export const nextMod3Tasks: CourseTask[] = [
  {
    id: "n3-jrp-typed-go-client",
    courseId: "nextjs-go",
    moduleSlug: "next-go-bff",
    order: 0,
    title: "Типизированный Go HTTP-клиент с Zod и x-request-id",
    subtitle: "Прокинь Authorization + x-request-id, обработай статус Go и проверь ответ через Zod",
    difficulty: "junior-plus",
    xp: 120,
    estimatedMinutes: 12,
    levelBadge: "Junior+ · BFF Client",
    tags: ["nextjs", "fetch", "zod", "go-client"],
    kind: "ts-test",
    scenario:
      "Напиши переиспользуемый клиент `fetchGoResource(url, schema, opts)` для Next.js BFF, который принимает кастомный `fetcher` (по умолчанию глобальный `fetch`), ставит заголовки `Accept: application/json`, `x-request-id` и опциональный `Authorization: Bearer ...`, бросает типизированную `GoUpstreamError(status, message)` при `!res.ok`, и валидирует JSON ответа переданной Zod-схемой!",
    requirements: [
      "Класс `GoUpstreamError extends Error` с полем `readonly status: number`.",
      "Передай в `fetcher(url, { headers, signal })` заголовки `Accept: \"application/json\"`, `\"x-request-id\": opts.requestId`, и `Authorization: \"Bearer \" + opts.token` (только если `opts.token` задан).",
      "Если `!res.ok` — брось `new GoUpstreamError(res.status, \"Go service error\")`.",
      "Распарси `await res.json()` и проверь через `schema.safeParse(data)`. Если не сошлось с контрактом — брось `new GoUpstreamError(502, \"Invalid upstream payload\")`!",
    ],
    entryFile: "client.ts",
    language: "typescript",
    starterCode: `import type { z } from "zod";

export class GoUpstreamError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "GoUpstreamError";
  }
}

export interface GoClientOpts {
  requestId: string;
  token?: string;
  timeoutMs?: number;
  fetcher?: typeof fetch;
}

export async function fetchGoResource<T>(
  url: string,
  schema: z.ZodType<T>,
  opts: GoClientOpts
): Promise<T> {
  void url;
  void schema;
  void opts;
  // TODO: собери заголовки, вызови fetcher с AbortSignal.timeout, проверь res.ok и schema.safeParse
  throw new GoUpstreamError(501, "not implemented");
}
`,
    tsTestCode: `import { describe, expect, test } from "bun:test";
import { z } from "zod";
import { fetchGoResource, GoUpstreamError } from "./client";

const UserSchema = z.object({ id: z.number(), name: z.string() });

describe("fetchGoResource", () => {
  test("sends headers and validates Go JSON with Zod", async () => {
    let seenHeaders: Record<string, string> = {};
    const fakeFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      seenHeaders = (init?.headers ?? {}) as Record<string, string>;
      return Response.json({ id: 7, name: "Gopher" }, { status: 200 });
    }) as typeof fetch;

    const user = await fetchGoResource("http://go-api/users/7", UserSchema, {
      requestId: "req-123",
      token: "jwt-abc",
      fetcher: fakeFetch,
    });
    expect(user).toEqual({ id: 7, name: "Gopher" });
    expect(seenHeaders["x-request-id"]).toBe("req-123");
    expect(seenHeaders["Authorization"]).toBe("Bearer jwt-abc");
  });

  test("throws GoUpstreamError(404) on non-ok status and 502 on contract mismatch", async () => {
    const fetch404 = (async () => Response.json({ error: "nope" }, { status: 404 })) as typeof fetch;
    try {
      await fetchGoResource("http://go-api/users/99", UserSchema, {
        requestId: "r1",
        fetcher: fetch404,
      });
      throw new Error("should fail");
    } catch (e) {
      expect(e).toBeInstanceOf(GoUpstreamError);
      expect((e as GoUpstreamError).status).toBe(404);
    }

    const fetchBadContract = (async () =>
      Response.json({ id: "wrong-type" }, { status: 200 })) as typeof fetch;
    try {
      await fetchGoResource("http://go-api/users/1", UserSchema, {
        requestId: "r2",
        fetcher: fetchBadContract,
      });
      throw new Error("should fail");
    } catch (e) {
      expect(e).toBeInstanceOf(GoUpstreamError);
      expect((e as GoUpstreamError).status).toBe(502);
    }
  });
});
`,
    hints: [
      {
        level: 1,
        title: "Заголовки и fetcher",
        content:
          "`const fn = opts.fetcher ?? fetch; const headers: Record<string, string> = { Accept: \"application/json\", \"x-request-id\": opts.requestId }; if (opts.token) headers[\"Authorization\"] = \`Bearer \${opts.token}\`;`.",
      },
      {
        level: 2,
        title: "Таймаут и проверка res.ok",
        content:
          "`const res = await fn(url, { headers, signal: AbortSignal.timeout(opts.timeoutMs ?? 4000) }); if (!res.ok) throw new GoUpstreamError(res.status, \`Go upstream \${res.status}\`);`.",
      },
      {
        level: 3,
        title: "Валидация контракта через Zod",
        content:
          "`const parsed = schema.safeParse(await res.json()); if (!parsed.success) throw new GoUpstreamError(502, \"Invalid upstream payload\"); return parsed.data;`.",
      },
    ],
    solutionCode: `import type { z } from "zod";

export class GoUpstreamError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "GoUpstreamError";
  }
}

export interface GoClientOpts {
  requestId: string;
  token?: string;
  timeoutMs?: number;
  fetcher?: typeof fetch;
}

export async function fetchGoResource<T>(
  url: string,
  schema: z.ZodType<T>,
  opts: GoClientOpts
): Promise<T> {
  const fn = opts.fetcher ?? fetch;
  const headers: Record<string, string> = {
    Accept: "application/json",
    "x-request-id": opts.requestId,
  };
  if (opts.token) {
    headers["Authorization"] = \`Bearer \${opts.token}\`;
  }

  const res = await fn(url, {
    headers,
    signal: AbortSignal.timeout(opts.timeoutMs ?? 4000),
  });

  if (!res.ok) {
    throw new GoUpstreamError(res.status, \`Go upstream returned \${res.status}\`);
  }

  const body = await res.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new GoUpstreamError(502, "Invalid upstream payload");
  }
  return parsed.data;
}
`,
    solutionExplanation:
      "Проверка ответа Go-бэкенда через Zod превращает тихое падение UI (`Cannot read properties of undefined`) в явный и наблюдаемый `502 Bad Gateway` на уровне BFF.",
  },
  {
    id: "n3-md-bff-aggregator",
    courseId: "nextjs-go",
    moduleSlug: "next-go-bff",
    order: 0,
    title: "BFF Агрегатор с Graceful Degradation (Promise.allSettled)",
    subtitle: "Опроси 3 Go-сервиса параллельно и не роняй страницу, если упали рекомендации",
    difficulty: "middle",
    xp: 160,
    estimatedMinutes: 14,
    levelBadge: "Middle · Resilience",
    tags: ["nextjs", "BFF", "Promise.allSettled", "graceful-degradation"],
    kind: "ts-test",
    scenario:
      "Главная страница личного кабинета в Next.js RSC вызывает 3 Go-микросервиса параллельно: `getUser()` (критичный), `getBalance()` (критичный) и `getRecommendations()` (некритичный!). Реализуй `loadDashboard(deps)`: если упал `getUser` или `getBalance` — пробрось ошибку; если упали только `getRecommendations` — верни `recommendations: []` и `degraded: true`!",
    requirements: [
      "Запусти все 3 вызова **параллельно** через `Promise.allSettled([deps.getUser(), deps.getBalance(), deps.getRecommendations()])`.",
      "Если `userRes.status === \"rejected\"` → брось ошибку `userRes.reason`.",
      "Если `balanceRes.status === \"rejected\"` → брось ошибку `balanceRes.reason`.",
      "Если `recsRes.status === \"rejected\"` → верни `{ user, balance, recommendations: [], degraded: true }`.",
      "Если все 3 успешны → верни `{ user, balance, recommendations, degraded: false }`.",
    ],
    entryFile: "dashboard.ts",
    language: "typescript",
    starterCode: `export interface DashboardDeps {
  getUser: () => Promise<{ id: string; name: string }>;
  getBalance: () => Promise<{ amountMinor: number; currency: string }>;
  getRecommendations: () => Promise<string[]>;
}

export interface DashboardView {
  user: { id: string; name: string };
  balance: { amountMinor: number; currency: string };
  recommendations: string[];
  degraded: boolean;
}

export async function loadDashboard(deps: DashboardDeps): Promise<DashboardView> {
  // TODO: Promise.allSettled по 3 Go-сервисам + graceful degradation для recommendations
  void deps;
  throw new Error("not implemented");
}
`,
    tsTestCode: `import { describe, expect, test } from "bun:test";
import { loadDashboard } from "./dashboard";

describe("loadDashboard BFF aggregator", () => {
  test("returns full data with degraded=false when all 3 succeed", async () => {
    const res = await loadDashboard({
      getUser: async () => ({ id: "u1", name: "Алиса" }),
      getBalance: async () => ({ amountMinor: 5000, currency: "RUB" }),
      getRecommendations: async () => ["Go Book", "SQL Course"],
    });
    expect(res).toEqual({
      user: { id: "u1", name: "Алиса" },
      balance: { amountMinor: 5000, currency: "RUB" },
      recommendations: ["Go Book", "SQL Course"],
      degraded: false,
    });
  });

  test("degrades gracefully when recommendations fail", async () => {
    const res = await loadDashboard({
      getUser: async () => ({ id: "u1", name: "Алиса" }),
      getBalance: async () => ({ amountMinor: 5000, currency: "RUB" }),
      getRecommendations: async () => {
        throw new Error("recs timeout");
      },
    });
    expect(res.degraded).toBe(true);
    expect(res.recommendations).toEqual([]);
    expect(res.balance.amountMinor).toBe(5000);
  });

  test("fails when critical user or balance service fails", async () => {
    await expect(
      loadDashboard({
        getUser: async () => {
          throw new Error("auth down");
        },
        getBalance: async () => ({ amountMinor: 0, currency: "RUB" }),
        getRecommendations: async () => [],
      })
    ).rejects.toThrow("auth down");
  });
});
`,
    hints: [
      {
        level: 1,
        title: "Деструктуризация Promise.allSettled",
        content: "`const [userRes, balRes, recRes] = await Promise.allSettled([deps.getUser(), deps.getBalance(), deps.getRecommendations()]);`.",
      },
      {
        level: 2,
        title: "Проверка критичных сервисов",
        content: "`if (userRes.status === \"rejected\") throw userRes.reason; if (balRes.status === \"rejected\") throw balRes.reason;`.",
      },
      {
        level: 3,
        title: "Fallback для рекомендаций",
        content: "`const degraded = recRes.status === \"rejected\"; const recommendations = recRes.status === \"fulfilled\" ? recRes.value : [];`.",
      },
    ],
    solutionCode: `export interface DashboardDeps {
  getUser: () => Promise<{ id: string; name: string }>;
  getBalance: () => Promise<{ amountMinor: number; currency: string }>;
  getRecommendations: () => Promise<string[]>;
}

export interface DashboardView {
  user: { id: string; name: string };
  balance: { amountMinor: number; currency: string };
  recommendations: string[];
  degraded: boolean;
}

export async function loadDashboard(deps: DashboardDeps): Promise<DashboardView> {
  const [userRes, balRes, recRes] = await Promise.allSettled([
    deps.getUser(),
    deps.getBalance(),
    deps.getRecommendations(),
  ]);

  if (userRes.status === "rejected") {
    throw userRes.reason;
  }
  if (balRes.status === "rejected") {
    throw balRes.reason;
  }

  const degraded = recRes.status === "rejected";
  return {
    user: userRes.value,
    balance: balRes.value,
    recommendations: recRes.status === "fulfilled" ? recRes.value : [],
    degraded,
  };
}
`,
    solutionExplanation:
      "`Promise.allSettled` запускает запросы к Go-микросервисам одновременно (latency = max, а не sum) и позволяет странице выжить при падении второстепенного сервиса.",
  },
  {
    id: "n3-sr-cookie-bearer-proxy",
    courseId: "nextjs-go",
    moduleSlug: "next-go-bff",
    order: 0,
    title: "Next.js BFF Proxy: httpOnly Cookie → Go Bearer + Idempotency",
    subtitle: "Безопасное проксирование мутаций из браузера в Go-бэкенд без утечки токенов",
    difficulty: "senior",
    xp: 190,
    estimatedMinutes: 16,
    levelBadge: "Senior · Auth BFF",
    tags: ["nextjs", "BFF", "cookies", "Bearer", "idempotency"],
    kind: "ts-test",
    scenario:
      "Браузер шлёт `POST /api/payments` в Next.js с httpOnly cookie `session_token=...` и заголовком `Idempotency-Key`. Реализуй `proxyPaymentToGo(req, goBaseUrl, fetcher)`: достань `session_token` из `Cookie` (если нет → `401`), проверь `Idempotency-Key` (если нет → `400`), прокинь в Go с `Authorization: Bearer <token>` и `Idempotency-Key`, а ответ Go смаппь обратно (если Go вернул `5xx` — не свети сырое тело Go клиенту, верни `502` с `{\"error\":\"payment service unavailable\"}`)!",
    requirements: [
      "Извлеки `session_token` из заголовка `Cookie` (может быть среди других кук: `theme=dark; session_token=abc123; lang=ru`). Если нет → `401`.",
      "Проверь наличие заголовка `Idempotency-Key` (если пустой → `400`).",
      "Отправь `POST ${goBaseUrl}/v1/payments` с `Authorization: Bearer ${token}`, `Idempotency-Key`, `Content-Type: application/json` и телом запроса.",
      "Если Go вернул статус `< 500` (например `201`, `400`, `409`) — верни этот же статус и JSON-тело клиенту.",
      "Если Go вернул статус `>= 500` — верни `502` с `{\"error\":\"payment service unavailable\"}` (никакой утечки внутренних ошибок Go!).",
    ],
    entryFile: "proxy.ts",
    language: "typescript",
    starterCode: `export function parseCookie(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name && rest.length > 0) {
      return decodeURIComponent(rest.join("="));
    }
  }
  return null;
}

export async function proxyPaymentToGo(
  req: Request,
  goBaseUrl: string,
  fetcher: typeof fetch = fetch
): Promise<Response> {
  // TODO: cookie -> 401, Idempotency-Key -> 400, прокси в Go, защита 5xx -> 502
  void req;
  void goBaseUrl;
  void fetcher;
  return Response.json({ error: "not implemented" }, { status: 501 });
}
`,
    tsTestCode: `import { describe, expect, test } from "bun:test";
import { proxyPaymentToGo } from "./proxy";

describe("proxyPaymentToGo BFF", () => {
  test("returns 401 without session_token cookie and 400 without Idempotency-Key", async () => {
    const r401 = await proxyPaymentToGo(
      new Request("http://localhost/api/payments", { method: "POST", body: "{}" }),
      "http://go:8080"
    );
    expect(r401.status).toBe(401);

    const r400 = await proxyPaymentToGo(
      new Request("http://localhost/api/payments", {
        method: "POST",
        headers: { Cookie: "theme=crimson; session_token=tok-1" },
        body: "{}",
      }),
      "http://go:8080"
    );
    expect(r400.status).toBe(400);
  });

  test("forwards Bearer + Idempotency-Key and passes through 201 / 409", async () => {
    let fwdAuth = "";
    let fwdKey = "";
    const fakeGo = (async (_url: string | URL | Request, init?: RequestInit) => {
      const h = init?.headers as Record<string, string>;
      fwdAuth = h["Authorization"];
      fwdKey = h["Idempotency-Key"];
      return Response.json({ id: "pay-1" }, { status: 201 });
    }) as typeof fetch;

    const res = await proxyPaymentToGo(
      new Request("http://localhost/api/payments", {
        method: "POST",
        headers: {
          Cookie: "a=1; session_token=secret-jwt; b=2",
          "Idempotency-Key": "idem-99",
        },
        body: JSON.stringify({ amount: 500 }),
      }),
      "http://go:8080",
      fakeGo
    );

    expect(res.status).toBe(201);
    expect(fwdAuth).toBe("Bearer secret-jwt");
    expect(fwdKey).toBe("idem-99");
    expect(await res.json()).toEqual({ id: "pay-1" });
  });

  test("masks Go 500 internal error as 502", async () => {
    const fakeGo500 = (async () =>
      new Response("panic: pq password leaked", { status: 500 })) as typeof fetch;

    const res = await proxyPaymentToGo(
      new Request("http://localhost/api/payments", {
        method: "POST",
        headers: { Cookie: "session_token=t1", "Idempotency-Key": "k1" },
        body: "{}",
      }),
      "http://go:8080",
      fakeGo500
    );
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "payment service unavailable" });
  });
});
`,
    hints: [
      {
        level: 1,
        title: "Используй готовый parseCookie",
        content: "`const token = parseCookie(req.headers.get(\"Cookie\"), \"session_token\"); if (!token) return Response.json({ error: \"unauthorized\" }, { status: 401 });`.",
      },
      {
        level: 2,
        title: "Проброс тела",
        content: "Прочитай `const rawBody = await req.text()` и отправь в `fetcher(\`${goBaseUrl}/v1/payments\`, { method: \"POST\", headers: { ... }, body: rawBody })`.",
      },
      {
        level: 3,
        title: "Маскировка 5xx",
        content: "`if (goRes.status >= 500) return Response.json({ error: \"payment service unavailable\" }, { status: 502 });` — иначе верни `new Response(await goRes.text(), { status: goRes.status, headers: { \"Content-Type\": \"application/json\" } })`.",
      },
    ],
    solutionCode: `export function parseCookie(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name && rest.length > 0) {
      return decodeURIComponent(rest.join("="));
    }
  }
  return null;
}

export async function proxyPaymentToGo(
  req: Request,
  goBaseUrl: string,
  fetcher: typeof fetch = fetch
): Promise<Response> {
  const token = parseCookie(req.headers.get("Cookie"), "session_token");
  if (!token) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const idemKey = req.headers.get("Idempotency-Key")?.trim();
  if (!idemKey) {
    return Response.json({ error: "Idempotency-Key required" }, { status: 400 });
  }

  const rawBody = await req.text();
  const goRes = await fetcher(\`\${goBaseUrl}/v1/payments\`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: \`Bearer \${token}\`,
      "Idempotency-Key": idemKey,
    },
    body: rawBody,
  });

  if (goRes.status >= 500) {
    return Response.json({ error: "payment service unavailable" }, { status: 502 });
  }

  return new Response(await goRes.text(), {
    status: goRes.status,
    headers: { "Content-Type": "application/json" },
  });
}
`,
    solutionExplanation:
      "Классический безопасный BFF-прокси: токен никогда не попадает в клиентский JS, а падения внутреннего Go-сервиса аккуратно скрываются за `502`.",
  },
];

// ============================================================================
// NEXT MODULE 4: NEXT.JS + GRPC / CONNECT-RPC / PROTOBUF
// ============================================================================
export const nextMod4GrpcProto: CourseModule = {
  slug: "next-grpc-proto",
  courseId: "nextjs-go",
  order: 4,
  title: "Next.js + Go · Модуль 4: gRPC, Connect-RPC и Protobuf в Monorepo",
  shortTitle: "Next + gRPC/Proto",
  subtitle: "Почему браузер не умеет чистый gRPC, Server-side gRPC, Connect-RPC, buf Go+TS и BigInt/int64",
  description:
    "Связываем Next.js с Go gRPC-сервером по-взрослому: разбираем 3 архитектурных способа (Next.js Server BFF → `@grpc/grpc-js`, Connect-RPC и gRPC-Gateway), настраиваем единый `buf.gen.yaml` на Go + TypeScript (`protoc-gen-es`), маппим 16 gRPC кодов в HTTP и обходим ловушку потери точности `int64` (`bigint`) в JSON.",
  accent: "crimson",
  icon: "zap",
  estimatedHours: "4–5 часов",
  skills: [
    "Server-side gRPC in Next.js",
    "Connect-RPC & gRPC-Web",
    "Monorepo buf.gen.yaml (Go+TS)",
    "google.api.http (gRPC-Gateway)",
    "gRPC Code → HTTP Mapping",
    "Proto int64 / BigInt Safety",
  ],
  theory: [
    {
      id: "next-grpc-3-ways",
      title: "3 способа подключить Next.js к Go gRPC-серверу",
      badge: "Architecture",
      levelTag: "Go + Next.js",
      summary:
        "Браузер не умеет открывать нативный gRPC поверх HTTP/2 с trailers напрямую. Но у Next.js есть серверная часть — и это открывает три чётких продакшн-паттерна!",
      paragraphs: [
        "**Способ 1 (Рекомендуемый для Next.js App Router): Server-side gRPC BFF**. React Server Components, Server Actions и Route Handlers работают на сервере (Node/Bun), где полноценно живёт нативный HTTP/2 клиент (`@grpc/grpc-js` или `@connectrpc/connect-node`)! Браузер общается с Next.js по обычному HTTPS, а Next.js держит один долгоживущий мультиплексированный HTTP/2 канал прямо к твоему Go gRPC-серверу. Плюсы: 0 прокси-слоёв вроде Envoy, бинарная скорость, секретные метаданные не выходят наружу!",
        "**Способ 2 (Современный хит): Connect-RPC (`connectrpc.com`)**. Ты пишешь обычный `.proto`, генерируешь сервер для Go (`connect-go`) и клиент для TypeScript (`protoc-gen-es`). Один и тот же Go HTTP/2-сервер одновременно понимает нативный gRPC, gRPC-Web и обычный JSON/HTTP — работает и на сервере Next.js, и прямо из браузера!",
        "**Способ 3: gRPC-Gateway (`google.api.http`)**. В `.proto` дописываешь аннотации `option (google.api.http) = { post: \"/v1/orders\" body: \"*\" };` — и Go автоматически поднимает REST-прокси поверх твоего gRPC-сервера.",
        "**Ловушка `int64` / `BigInt` в TypeScript**: в Protobuf деньги и snowflake-ID имеют тип `int64`. Но `Number` в JS безопасно хранит только до `2^53 - 1`, а `JSON.stringify` вообще ПАДАЕТ с `TypeError: Do not know how to serialize a BigInt`! Поэтому в Protobuf-JSON `int64` всегда сериализуют как `string` (или в Go/TS явно конвертируют `bigint → string` перед отдачей в `Response.json()`).",
      ],
      comparisonTable: {
        headers: ["Подход", "Где идёт gRPC", "Плюсы", "Минусы"],
        rows: [
          ["Next.js Server → Go gRPC", "Сервер Next.js ↔ Go", "Нативный HTTP/2, нет Envoy, скрыты сервисы", "Нужен BFF-слой для клиентских кликов"],
          ["Connect-RPC (`connect-go`)", "И сервер, и браузер", "Единый .proto, работает с `curl` и `fetch`", "Нужно подключить `connect-go` на Go"],
          ["gRPC-Gateway", "REST снаружи, gRPC внутри", "Авто-OpenAPI/Swagger из `.proto`", "Дополнительный gateway-слой"],
        ],
      },
    },
  ],
};

export const nextMod4Tasks: CourseTask[] = [
  {
    id: "n4-md-grpc-to-http-mapper",
    courseId: "nextjs-go",
    moduleSlug: "next-grpc-proto",
    order: 0,
    title: "Маппер Go gRPC Status Codes → Next.js HTTP Response",
    subtitle: "Конвертируй 16 gRPC-кодов в чистые HTTP-статусы без утечки INTERNAL-деталей",
    difficulty: "middle",
    xp: 150,
    estimatedMinutes: 12,
    levelBadge: "Middle · gRPC→HTTP",
    tags: ["nextjs", "grpc", "status-codes", "BFF"],
    kind: "ts-test",
    scenario:
      "Сервер Next.js вызвал Go gRPC-сервис и получил `GrpcError { code, details }`. Реализуй `grpcErrorToResponse(err)`, который аккуратно маппит стандартные числовые коды gRPC в `Response.json(...)` для фронтенда, скрывая сырые детали при `INTERNAL (13)` и `UNAVAILABLE (14)`!",
    requirements: [
      "Используй стандартные коды gRPC: `3 INVALID_ARGUMENT → 400`, `16 UNAUTHENTICATED → 401`, `7 PERMISSION_DENIED → 403`, `5 NOT_FOUND → 404`, `6 ALREADY_EXISTS → 409`, `9 FAILED_PRECONDITION → 422`, `8 RESOURCE_EXHAUSTED → 429`, `4 DEADLINE_EXCEEDED → 504`, `14 UNAVAILABLE → 503`, `13 INTERNAL` (и любые другие) → `500`.",
      "Для клиентских кодов (`400..429`) передавай `details` в поле `{ error: err.details, grpcCode: err.code }`.",
      "Для серверных кодов (`500`, `503`, `504`) НЕ свети `err.details` наружу — отдавай безопасное сообщение (`\"internal server error\"`, `\"service unavailable\"`, `\"upstream timeout\"`)!",
    ],
    entryFile: "grpc_http.ts",
    language: "typescript",
    starterCode: `export const GrpcCode = {
  INVALID_ARGUMENT: 3,
  DEADLINE_EXCEEDED: 4,
  NOT_FOUND: 5,
  ALREADY_EXISTS: 6,
  PERMISSION_DENIED: 7,
  RESOURCE_EXHAUSTED: 8,
  FAILED_PRECONDITION: 9,
  INTERNAL: 13,
  UNAVAILABLE: 14,
  UNAUTHENTICATED: 16,
} as const;

export interface GrpcErrorLike {
  code: number;
  details: string;
}

export function grpcErrorToResponse(err: GrpcErrorLike): Response {
  // TODO: смаппь gRPC code -> HTTP status и скрой details для 5xx!
  void err;
  return Response.json({ error: "not implemented" }, { status: 500 });
}
`,
    tsTestCode: `import { describe, expect, test } from "bun:test";
import { GrpcCode, grpcErrorToResponse } from "./grpc_http";

describe("grpcErrorToResponse", () => {
  test("maps client errors and preserves safe details", async () => {
    const cases = [
      [GrpcCode.INVALID_ARGUMENT, 400],
      [GrpcCode.UNAUTHENTICATED, 401],
      [GrpcCode.PERMISSION_DENIED, 403],
      [GrpcCode.NOT_FOUND, 404],
      [GrpcCode.ALREADY_EXISTS, 409],
      [GrpcCode.FAILED_PRECONDITION, 422],
      [GrpcCode.RESOURCE_EXHAUSTED, 429],
    ] as const;

    for (const [code, httpStatus] of cases) {
      const res = grpcErrorToResponse({ code, details: "client msg" });
      expect(res.status).toBe(httpStatus);
      expect(await res.json()).toEqual({ error: "client msg", grpcCode: code });
    }
  });

  test("masks internal Go details on 500/503/504", async () => {
    const r500 = grpcErrorToResponse({
      code: GrpcCode.INTERNAL,
      details: "pq: secret dsn leaked",
    });
    expect(r500.status).toBe(500);
    const body500 = (await r500.json()) as { error: string };
    expect(body500.error).not.toContain("secret dsn");

    const r504 = grpcErrorToResponse({
      code: GrpcCode.DEADLINE_EXCEEDED,
      details: "context deadline exceeded on 10.0.0.5",
    });
    expect(r504.status).toBe(504);
    const body504 = (await r504.json()) as { error: string };
    expect(body504.error).not.toContain("10.0.0.5");
  });
});
`,
    hints: [
      {
        level: 1,
        title: "Таблица маппинга",
        content: "Сделай `switch (err.code)` для каждого из 10 кодов из `GrpcCode`.",
      },
      {
        level: 2,
        title: "Безопасность 5xx",
        content: "В ветках `DEADLINE_EXCEEDED` (504), `UNAVAILABLE` (503) и `default` (500) подставляй фиксированную строку вместо `err.details`.",
      },
      {
        level: 3,
        title: "Формат ответа",
        content: "`return Response.json({ error: msg, grpcCode: err.code }, { status });`.",
      },
    ],
    solutionCode: `export const GrpcCode = {
  INVALID_ARGUMENT: 3,
  DEADLINE_EXCEEDED: 4,
  NOT_FOUND: 5,
  ALREADY_EXISTS: 6,
  PERMISSION_DENIED: 7,
  RESOURCE_EXHAUSTED: 8,
  FAILED_PRECONDITION: 9,
  INTERNAL: 13,
  UNAVAILABLE: 14,
  UNAUTHENTICATED: 16,
} as const;

export interface GrpcErrorLike {
  code: number;
  details: string;
}

export function grpcErrorToResponse(err: GrpcErrorLike): Response {
  switch (err.code) {
    case GrpcCode.INVALID_ARGUMENT:
      return Response.json({ error: err.details, grpcCode: err.code }, { status: 400 });
    case GrpcCode.UNAUTHENTICATED:
      return Response.json({ error: err.details, grpcCode: err.code }, { status: 401 });
    case GrpcCode.PERMISSION_DENIED:
      return Response.json({ error: err.details, grpcCode: err.code }, { status: 403 });
    case GrpcCode.NOT_FOUND:
      return Response.json({ error: err.details, grpcCode: err.code }, { status: 404 });
    case GrpcCode.ALREADY_EXISTS:
      return Response.json({ error: err.details, grpcCode: err.code }, { status: 409 });
    case GrpcCode.FAILED_PRECONDITION:
      return Response.json({ error: err.details, grpcCode: err.code }, { status: 422 });
    case GrpcCode.RESOURCE_EXHAUSTED:
      return Response.json({ error: err.details, grpcCode: err.code }, { status: 429 });
    case GrpcCode.DEADLINE_EXCEEDED:
      return Response.json({ error: "upstream timeout", grpcCode: err.code }, { status: 504 });
    case GrpcCode.UNAVAILABLE:
      return Response.json({ error: "service unavailable", grpcCode: err.code }, { status: 503 });
    default:
      return Response.json({ error: "internal server error", grpcCode: err.code }, { status: 500 });
  }
}
`,
    solutionExplanation:
      "Единый маппер гарантирует консистентные HTTP-коды во всех Next.js Route Handlers и предотвращает утечку внутренних ошибок Go gRPC.",
  },
  {
    id: "n4-mp-buf-monorepo-go-ts",
    courseId: "nextjs-go",
    moduleSlug: "next-grpc-proto",
    order: 0,
    title: "Monorepo buf.gen.yaml: Кодогенерация для Go + Next.js (TS)",
    subtitle: "Одной командой buf generate собираем gen/go/*.pb.go и web/src/gen/*_pb.ts (protoc-gen-es)",
    difficulty: "middle-plus",
    xp: 160,
    estimatedMinutes: 12,
    levelBadge: "Middle+ · buf Go+TS",
    tags: ["buf", "protobuf", "nextjs", "protoc-gen-es", "monorepo"],
    kind: "yaml-check",
    scenario:
      "В монорепозитории рядом лежат `backend/` (Go) и `web/` (Next.js). Настрой `buf.gen.yaml` (version: v2), который из одной папки `.proto` файлов генерирует одновременно: 1) Go-структуры (`protoc-gen-go` → `backend/gen/go`); 2) Go gRPC (`protoc-gen-go-grpc` → `backend/gen/go`); 3) TypeScript клиент и типы для Next.js (`protoc-gen-es` или `buf.build/bufbuild/es` → `web/src/gen` с `target=ts`)!",
    requirements: [
      "Укажи `version: v2`.",
      "Плагин Go Protobuf (`protoc-gen-go` / `buf.build/protocolbuffers/go`) с `out: backend/gen/go` и `paths=source_relative`.",
      "Плагин Go gRPC (`protoc-gen-go-grpc` / `buf.build/grpc/go`) с `out: backend/gen/go` и `paths=source_relative`.",
      "Плагин TypeScript (`protoc-gen-es` / `buf.build/bufbuild/es`) с `out: web/src/gen` и `target=ts`.",
    ],
    entryFile: "buf.gen.yaml",
    language: "yaml",
    starterCode: `# Monorepo buf.gen.yaml: одновременно Go backend + Next.js TypeScript!
version: v2

plugins:
  # TODO: 1) Go protobuf -> backend/gen/go (paths=source_relative)
  # TODO: 2) Go gRPC -> backend/gen/go (paths=source_relative)
  # TODO: 3) TypeScript (protoc-gen-es) -> web/src/gen (target=ts)
`,
    staticChecks: [
      {
        id: "v2",
        name: "Формат buf.gen.yaml v2",
        description: "Указана version: v2",
        mustMatch: ["version:\\s*v2"],
        failureHint: "Укажи `version: v2`",
      },
      {
        id: "go-plugins",
        name: "Go плагины в backend/gen/go с paths=source_relative",
        description: "Подключены генераторы Go и Go gRPC",
        mustMatch: ["out:\\s*backend/gen/go", "paths=source_relative"],
        anyMatch: ["protoc-gen-go-grpc", "buf\\.build/grpc/go"],
        failureHint: "Подключи protoc-gen-go и protoc-gen-go-grpc с out: backend/gen/go и opt: paths=source_relative",
      },
      {
        id: "ts-plugin",
        name: "TypeScript плагин protoc-gen-es в web/src/gen с target=ts",
        description: "Генерируется строго типизированный TS-код для Next.js",
        mustMatch: ["out:\\s*web/src/gen", "target=ts"],
        anyMatch: ["protoc-gen-es", "buf\\.build/bufbuild/es"],
        failureHint: "Добавь плагин `local: protoc-gen-es` (или `remote: buf.build/bufbuild/es`) с `out: web/src/gen` и `target=ts`",
      },
    ],
    hints: [
      {
        level: 1,
        title: "Три плагина в plugins:",
        content: "Добавь 3 элемента массива: `protoc-gen-go`, `protoc-gen-go-grpc` и `protoc-gen-es`.",
      },
      {
        level: 2,
        title: "Опция target=ts для Next.js",
        content: "`protoc-gen-es` по умолчанию генерит `.js` + `.d.ts`; опция `target=ts` даёт чистые `.ts` файлы, которые Turbopack/Next.js компилирует напрямую!",
      },
      {
        level: 3,
        title: "Готовый блок для TS",
        content: "`- local: protoc-gen-es\n  out: web/src/gen\n  opt:\n    - target=ts`.",
      },
    ],
    solutionCode: `version: v2

plugins:
  - local: protoc-gen-go
    out: backend/gen/go
    opt:
      - paths=source_relative
  - local: protoc-gen-go-grpc
    out: backend/gen/go
    opt:
      - paths=source_relative
  - local: protoc-gen-es
    out: web/src/gen
    opt:
      - target=ts
`,
    solutionExplanation:
      "Единый `.proto` → одна команда `buf generate` → 100% синхронные типы между Go-сервером и Next.js без ручного дублирования интерфейсов!",
  },
  {
    id: "n4-mp-proto-http-gateway",
    courseId: "nextjs-go",
    moduleSlug: "next-grpc-proto",
    order: 0,
    title: ".proto с google.api.http (gRPC-Gateway) для Next.js + Go",
    subtitle: "Опиши CheckoutService с REST-аннотациями GET/POST прямо поверх gRPC контракта",
    difficulty: "middle-plus",
    xp: 165,
    estimatedMinutes: 14,
    levelBadge: "Middle+ · gRPC-Gateway",
    tags: ["protobuf", "grpc-gateway", "google.api.http", "nextjs"],
    kind: "proto-check",
    scenario:
      "Спроектируй `checkout.proto`, который одновременно работает как нативный gRPC для Go-сервисов И как чистый REST API для Next.js через аннотации `google.api.http`: `POST /v1/checkouts` (`CreateCheckout`) и `GET /v1/checkouts/{id}` (`GetCheckout`).",
    requirements: [
      "Импортируй `google/api/annotations.proto`.",
      "Опиши `CheckoutStatus` с `CHECKOUT_STATUS_UNSPECIFIED = 0`.",
      "В `service CheckoutService`: у `rpc CreateCheckout` добавь `option (google.api.http) = { post: \"/v1/checkouts\" body: \"*\" };`.",
      "У `rpc GetCheckout` добавь `option (google.api.http) = { get: \"/v1/checkouts/{id}\" };`.",
    ],
    entryFile: "checkout.proto",
    language: "protobuf",
    starterCode: `syntax = "proto3";

package checkout.v1;

option go_package = "github.com/acme/shop/gen/checkout/v1;checkoutv1";

// TODO: импортируй "google/api/annotations.proto"

enum CheckoutStatus {
  // TODO: CHECKOUT_STATUS_UNSPECIFIED = 0 + статусы
}

message CreateCheckoutRequest {
  string idempotency_key = 1;
  int64 total_minor = 2;
  string currency = 3;
}

message Checkout {
  string id = 1;
  int64 total_minor = 2;
  string currency = 3;
  CheckoutStatus status = 4;
}

message GetCheckoutRequest {
  string id = 1;
}

service CheckoutService {
  // TODO: rpc CreateCheckout с option (google.api.http) POST /v1/checkouts + body: "*"
  // TODO: rpc GetCheckout с option (google.api.http) GET /v1/checkouts/{id}
}
`,
    staticChecks: [
      {
        id: "annotations-import",
        name: "Импорт google/api/annotations.proto",
        description: "Подключены HTTP-аннотации gRPC-Gateway",
        mustMatch: ["import\\s+\"google/api/annotations\\.proto\"\\s*;"],
        failureHint: "Добавь `import \"google/api/annotations.proto\";`",
      },
      {
        id: "enum-unspec",
        name: "CHECKOUT_STATUS_UNSPECIFIED = 0",
        description: "Корректное нулевое значение enum",
        mustMatch: ["CHECKOUT_STATUS_UNSPECIFIED\\s*=\\s*0\\s*;"],
        failureHint: "Первым значением CheckoutStatus должно быть `CHECKOUT_STATUS_UNSPECIFIED = 0;`",
      },
      {
        id: "post-mapping",
        name: "CreateCheckout с POST /v1/checkouts и body: \"*\"",
        description: "POST аннотация для gRPC-Gateway настроена",
        mustMatch: [
          "rpc\\s+CreateCheckout\\s*\\(\\s*CreateCheckoutRequest\\s*\\)\\s*returns\\s*\\(\\s*Checkout\\s*\\)\\s*\\{[^}]*google\\.api\\.http[^}]*post\\s*:\\s*\"/v1/checkouts\"[^}]*body\\s*:\\s*\"\\*\"",
        ],
        failureHint: "В CreateCheckout добавь `option (google.api.http) = { post: \"/v1/checkouts\" body: \"*\" };`",
      },
      {
        id: "get-mapping",
        name: "GetCheckout с GET /v1/checkouts/{id}",
        description: "GET аннотация с path-параметром {id} настроена",
        mustMatch: [
          "rpc\\s+GetCheckout\\s*\\(\\s*GetCheckoutRequest\\s*\\)\\s*returns\\s*\\(\\s*Checkout\\s*\\)\\s*\\{[^}]*google\\.api\\.http[^}]*get\\s*:\\s*\"/v1/checkouts/\\{id\\}\"",
        ],
        failureHint: "В GetCheckout добавь `option (google.api.http) = { get: \"/v1/checkouts/{id}\" };`",
      },
    ],
    hints: [
      {
        level: 1,
        title: "Синтаксис блока option внутри rpc",
        content: "Вместо точки с запятой после `returns (Checkout)` ставится `{ option (google.api.http) = { ... }; }`.",
      },
      {
        level: 2,
        title: "Зачем body: \"*\"",
        content: "`body: \"*\"` говорит gRPC-Gateway, что все поля JSON-тела POST-запроса нужно разложить в поля `CreateCheckoutRequest`.",
      },
      {
        level: 3,
        title: "Готовый сервис",
        content: "Сверь синтаксис обоих RPC:",
        codeSnippet: `service CheckoutService {
  rpc CreateCheckout(CreateCheckoutRequest) returns (Checkout) {
    option (google.api.http) = {
      post: "/v1/checkouts"
      body: "*"
    };
  }
  rpc GetCheckout(GetCheckoutRequest) returns (Checkout) {
    option (google.api.http) = {
      get: "/v1/checkouts/{id}"
    };
  }
}`,
      },
    ],
    solutionCode: `syntax = "proto3";

package checkout.v1;

option go_package = "github.com/acme/shop/gen/checkout/v1;checkoutv1";

import "google/api/annotations.proto";

enum CheckoutStatus {
  CHECKOUT_STATUS_UNSPECIFIED = 0;
  CHECKOUT_STATUS_OPEN = 1;
  CHECKOUT_STATUS_PAID = 2;
}

message CreateCheckoutRequest {
  string idempotency_key = 1;
  int64 total_minor = 2;
  string currency = 3;
}

message Checkout {
  string id = 1;
  int64 total_minor = 2;
  string currency = 3;
  CheckoutStatus status = 4;
}

message GetCheckoutRequest {
  string id = 1;
}

service CheckoutService {
  rpc CreateCheckout(CreateCheckoutRequest) returns (Checkout) {
    option (google.api.http) = {
      post: "/v1/checkouts"
      body: "*"
    };
  }

  rpc GetCheckout(GetCheckoutRequest) returns (Checkout) {
    option (google.api.http) = {
      get: "/v1/checkouts/{id}"
    };
  }
}
`,
    solutionExplanation:
      "Аннотации `google.api.http` позволяют иметь единый `.proto` контракт для внутренних Go gRPC-вызовов и внешнего REST API для Next.js.",
  },
  {
    id: "n4-sr-full-next-grpc-bff",
    courseId: "nextjs-go",
    moduleSlug: "next-grpc-proto",
    order: 0,
    title: "Финальный BFF: Zod → Go gRPC Metadata + Safe BigInt → JSON",
    subtitle: "Полный цикл вызова Go gRPC из Next.js Route Handler с защитой BigInt и маппингом ошибок",
    difficulty: "senior",
    xp: 220,
    estimatedMinutes: 18,
    levelBadge: "Senior · Capstone",
    tags: ["nextjs", "zod", "grpc", "bigint", "metadata"],
    kind: "ts-test",
    scenario:
      "Финальная связка **Next.js + Zod + Go gRPC**: реализуй `handleTransferBFF(req, grpcClient)`: 1) распарси и провалидируй JSON тела через Zod (`fromId`, `toId` — положительные целые строки/числа, `amountMinor > 0`, `fromId !== toId`); 2) вызови `grpcClient.transfer(protoReq, { \"x-request-id\": ..., deadlineMs: 3000 })`, передав `BigInt` для `int64` полей Protobuf; 3) безопасно сериализуй `bigint` балансы из ответа Go в строки (`newFromBalance: resp.newFromBalance.toString()`), чтобы `Response.json()` не упал с `TypeError: BigInt`! 4) При ошибке gRPC (`code: 6` → `409`, `code: 9` → `422`, `code: 5` → `404`, иначе `500`) верни чистый HTTP ответ.",
    requirements: [
      "Валидация через Zod: `idempotencyKey` (непустая строка), `fromId` и `toId` (`z.coerce.bigint().refine(v => v > 0n)`), `amountMinor` (`z.coerce.bigint().refine(v => v > 0n)`), плюс `.refine(d => d.fromId !== d.toId)`! При ошибке валидации → `400`.",
      "Вызови `grpcClient.transfer(parsed.data, { requestId, deadlineMs: 3000 })`, где `requestId = req.headers.get(\"x-request-id\") || \"generated\"`.",
      "Успешный ответ Go содержит `bigint` поля `newFromBalance` и `newToBalance` — сконвертируй их в `string` перед `Response.json(..., { status: 200 })`!",
      "Если `grpcClient.transfer` кинул объект `{ code, details }`: `5 → 404`, `6 → 409`, `9 → 422`, остальное → `500` (без утечки внутренних деталей на `500`).",
    ],
    entryFile: "transfer_bff.ts",
    language: "typescript",
    starterCode: `import { z } from "zod";

export interface ProtoTransferReq {
  idempotencyKey: string;
  fromId: bigint;
  toId: bigint;
  amountMinor: bigint;
}

export interface ProtoTransferResp {
  newFromBalance: bigint;
  newToBalance: bigint;
}

export interface WalletGrpcClient {
  transfer: (
    req: ProtoTransferReq,
    meta: { requestId: string; deadlineMs: number }
  ) => Promise<ProtoTransferResp>;
}

export async function handleTransferBFF(
  req: Request,
  grpcClient: WalletGrpcClient
): Promise<Response> {
  void z;
  void req;
  void grpcClient;
  // TODO: Zod валидация с bigint -> вызов grpcClient -> безопасный JSON без BigInt crash -> маппинг gRPC ошибок
  return Response.json({ error: "not implemented" }, { status: 501 });
}
`,
    tsTestCode: `import { describe, expect, test } from "bun:test";
import { handleTransferBFF, type WalletGrpcClient } from "./transfer_bff";

describe("handleTransferBFF (Next.js + Zod + Go gRPC)", () => {
  test("validates input, passes BigInt + metadata to gRPC, serializes BigInt safely", async () => {
    let seenMeta: { requestId: string; deadlineMs: number } | null = null;
    let seenFrom: bigint = 0n;

    const client: WalletGrpcClient = {
      transfer: async (protoReq, meta) => {
        seenMeta = meta;
        seenFrom = protoReq.fromId;
        return {
          newFromBalance: 9007199254740993n, // > Number.MAX_SAFE_INTEGER!
          newToBalance: 500n,
        };
      },
    };

    const req = new Request("http://localhost/api/transfer", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-request-id": "trace-77" },
      body: JSON.stringify({
        idempotencyKey: "k-1",
        fromId: "100",
        toId: "200",
        amountMinor: "500",
      }),
    });

    const res = await handleTransferBFF(req, client);
    expect(res.status).toBe(200);
    expect(seenFrom).toBe(100n);
    expect(seenMeta).toEqual({ requestId: "trace-77", deadlineMs: 3000 });
    expect(await res.json()).toEqual({
      newFromBalance: "9007199254740993",
      newToBalance: "500",
    });
  });

  test("rejects self-transfer with 400 without calling gRPC", async () => {
    let called = false;
    const client: WalletGrpcClient = {
      transfer: async () => {
        called = true;
        return { newFromBalance: 0n, newToBalance: 0n };
      },
    };
    const res = await handleTransferBFF(
      new Request("http://localhost/api/transfer", {
        method: "POST",
        body: JSON.stringify({
          idempotencyKey: "k-2",
          fromId: "10",
          toId: "10",
          amountMinor: "100",
        }),
      }),
      client
    );
    expect(res.status).toBe(400);
    expect(called).toBe(false);
  });

  test("maps gRPC AlreadyExists (6) -> 409 and FailedPrecondition (9) -> 422", async () => {
    const dupClient: WalletGrpcClient = {
      transfer: async () => {
        throw { code: 6, details: "duplicate transfer" };
      },
    };
    const r409 = await handleTransferBFF(
      new Request("http://localhost/api/transfer", {
        method: "POST",
        body: JSON.stringify({ idempotencyKey: "k-dup", fromId: "1", toId: "2", amountMinor: "10" }),
      }),
      dupClient
    );
    expect(r409.status).toBe(409);

    const lowFundsClient: WalletGrpcClient = {
      transfer: async () => {
        throw { code: 9, details: "insufficient funds" };
      },
    };
    const r422 = await handleTransferBFF(
      new Request("http://localhost/api/transfer", {
        method: "POST",
        body: JSON.stringify({ idempotencyKey: "k-low", fromId: "1", toId: "2", amountMinor: "9999" }),
      }),
      lowFundsClient
    );
    expect(r422.status).toBe(422);
  });
});
`,
    hints: [
      {
        level: 1,
        title: "Zod схема с BigInt",
        content:
          "`const posBigInt = z.coerce.bigint().refine((v) => v > 0n, \"must be positive\");` и `.refine((d) => d.fromId !== d.toId, \"cannot transfer to self\")`.",
      },
      {
        level: 2,
        title: "Защита JSON от BigInt",
        content:
          "Обычный `Response.json(resp)` упадёт с `TypeError`, потому что JSON не поддерживает `bigint`! Преобразуй явно: `Response.json({ newFromBalance: resp.newFromBalance.toString(), newToBalance: resp.newToBalance.toString() })`.",
      },
      {
        level: 3,
        title: "Маппинг gRPC ошибок в catch",
        content:
          "В `catch (err)` проверь `const code = (err as { code?: number })?.code;` → `5 → 404`, `6 → 409`, `9 → 422`, иначе `500`.",
      },
    ],
    solutionCode: `import { z } from "zod";

export interface ProtoTransferReq {
  idempotencyKey: string;
  fromId: bigint;
  toId: bigint;
  amountMinor: bigint;
}

export interface ProtoTransferResp {
  newFromBalance: bigint;
  newToBalance: bigint;
}

export interface WalletGrpcClient {
  transfer: (
    req: ProtoTransferReq,
    meta: { requestId: string; deadlineMs: number }
  ) => Promise<ProtoTransferResp>;
}

const positiveBigInt = z.coerce.bigint().refine((v) => v > 0n, "must be positive");

const TransferBodySchema = z
  .object({
    idempotencyKey: z.string().trim().min(1),
    fromId: positiveBigInt,
    toId: positiveBigInt,
    amountMinor: positiveBigInt,
  })
  .refine((d) => d.fromId !== d.toId, {
    message: "fromId and toId must differ",
    path: ["toId"],
  });

export async function handleTransferBFF(
  req: Request,
  grpcClient: WalletGrpcClient
): Promise<Response> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return Response.json({ error: "invalid json" }, { status: 400 });
  }

  const parsed = TransferBodySchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json(
      { error: "validation failed", fieldErrors: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const requestId = req.headers.get("x-request-id")?.trim() || "generated";

  try {
    const resp = await grpcClient.transfer(parsed.data, {
      requestId,
      deadlineMs: 3000,
    });
    return Response.json(
      {
        newFromBalance: resp.newFromBalance.toString(),
        newToBalance: resp.newToBalance.toString(),
      },
      { status: 200 }
    );
  } catch (err) {
    const grpcErr = err as { code?: number; details?: string };
    switch (grpcErr?.code) {
      case 5:
        return Response.json({ error: grpcErr.details || "not found" }, { status: 404 });
      case 6:
        return Response.json({ error: grpcErr.details || "already exists" }, { status: 409 });
      case 9:
        return Response.json({ error: grpcErr.details || "failed precondition" }, { status: 422 });
      default:
        return Response.json({ error: "internal server error" }, { status: 500 });
    }
  }
}
`,
    solutionExplanation:
      "Это реальный продакшн-мост между Next.js и Go gRPC: строгий Zod с `bigint`, передача метаданных и deadline, безопасная сериализация 64-битных чисел без потери точности и аккуратный маппинг gRPC-кодов.",
  },
];
