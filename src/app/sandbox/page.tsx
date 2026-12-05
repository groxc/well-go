"use client";

import React, { useCallback, useMemo, useState } from "react";
import { Layers, Sparkles, Table2, Terminal } from "lucide-react";
import { VSCodeWorkspace } from "@/components/VSCodeWorkspace";
import { SANDBOX_TEMPLATES } from "@/data/cheatsheets";
import type { RunResult, TaskFile } from "@/types/course";

const SQL_SANDBOX_TEMPLATES = [
  {
    id: "sql-ltv",
    title: "LEFT JOIN + LTV",
    code: `-- Живая SQL-песочница: таблицы users, orders, ledger_entries (см. вкладку schema.sql)
SELECT
    u.id,
    u.name,
    u.tier,
    COUNT(o.id) AS paid_orders,
    COALESCE(SUM(o.amount_minor), 0) AS total_minor
FROM users u
LEFT JOIN orders o
    ON o.user_id = u.id
   AND o.status = 'paid'
GROUP BY u.id, u.name, u.tier
ORDER BY total_minor DESC, u.id ASC;
`,
  },
  {
    id: "sql-window",
    title: "Running Balance (Window)",
    code: `-- Нарастающий баланс по каждому счёту
SELECT
    account_id,
    created_at,
    delta,
    SUM(delta) OVER (
        PARTITION BY account_id
        ORDER BY created_at ASC, id ASC
    ) AS running_balance
FROM ledger_entries
ORDER BY account_id, created_at;
`,
  },
  {
    id: "sql-explain",
    title: "EXPLAIN QUERY PLAN",
    code: `EXPLAIN QUERY PLAN
SELECT u.name, o.amount_minor
FROM users u
JOIN orders o ON o.user_id = u.id
WHERE o.status = 'paid';
`,
  },
];

const TS_SANDBOX_TEMPLATES = [
  {
    id: "ts-zod-oneof",
    title: "Zod v4 + discriminatedUnion",
    code: `import { z } from "zod";

// Зеркало Protobuf oneof для Next.js BFF -> Go gRPC
const PaymentSchema = z.object({
  amountMinor: z.coerce.bigint().refine((v) => v > 0n, "amount > 0"),
  currency: z.enum(["RUB", "USD"]),
  method: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("card"), cardToken: z.string().min(8) }),
    z.object({ kind: z.literal("sbp"), phone: z.string().regex(/^\\+7\\d{10}$/) }),
  ]),
});

const ok = PaymentSchema.safeParse({
  amountMinor: "9007199254740993",
  currency: "RUB",
  method: { kind: "sbp", phone: "+79991234567" },
});

console.log("Valid:", ok.success);
if (ok.success) {
  console.log("Safe JSON DTO:", JSON.stringify({
    ...ok.data,
    amountMinor: ok.data.amountMinor.toString(),
  }, null, 2));
}
`,
  },
  {
    id: "ts-next-route",
    title: "Next.js Route Handler Demo",
    code: `// Тестируем Web Request / Response как в Next.js Route Handler
async function POST(req: Request): Promise<Response> {
  const body = (await req.json()) as { from: string; amount: number };
  return Response.json(
    { ok: true, transferred: body.amount, from: body.from },
    { status: 201 }
  );
}

const req = new Request("http://localhost/api/transfer", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ from: "wallet-1", amount: 5000 }),
});

const res = await POST(req);
console.log("Status:", res.status);
console.log("Body:", await res.json());
`,
  },
];

const SQL_SANDBOX_SCHEMA_PREVIEW = `-- Доступные таблицы в SQL-песочнице:
-- users(id, name, email, tier, created_at)
-- orders(id, user_id, status, amount_minor, created_at)
-- ledger_entries(id, account_id, delta, created_at)
`;

export default function SandboxPage() {
  const [sandboxMode, setSandboxMode] = useState<"go" | "sql" | "ts">("go");
  const [selectedGoId, setSelectedGoId] = useState(SANDBOX_TEMPLATES[0].id);
  const [selectedSqlId, setSelectedSqlId] = useState(SQL_SANDBOX_TEMPLATES[0].id);
  const [selectedTsId, setSelectedTsId] = useState(TS_SANDBOX_TEMPLATES[0].id);
  const [goCode, setGoCode] = useState(SANDBOX_TEMPLATES[0].code);
  const [sqlCode, setSqlCode] = useState(SQL_SANDBOX_TEMPLATES[0].code);
  const [tsCode, setTsCode] = useState(TS_SANDBOX_TEMPLATES[0].code);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);

  const activeCode = sandboxMode === "go" ? goCode : sandboxMode === "sql" ? sqlCode : tsCode;

  const handleRun = useCallback(
    async (enableRace: boolean) => {
      setRunning(true);
      const apiMode =
        sandboxMode === "go"
          ? "sandbox"
          : sandboxMode === "sql"
            ? "sql-sandbox"
            : "ts-sandbox";
      try {
        const res = await fetch("/api/go/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: apiMode,
            code: activeCode,
            enableRace,
          }),
        });
        const data = (await res.json()) as RunResult;
        setResult(data);
      } catch (err) {
        setResult({
          ok: false,
          passedAll: false,
          mode: apiMode,
          durationMs: 0,
          tests: [],
          stdout: "",
          stderr: err instanceof Error ? err.message : "Ошибка запуска песочницы",
          diagnostics: [],
        });
      } finally {
        setRunning(false);
      }
    },
    [activeCode, sandboxMode]
  );

  const sqlRefs = useMemo<TaskFile[]>(
    () => [
      {
        name: "schema.sql",
        language: "sql",
        content: SQL_SANDBOX_SCHEMA_PREVIEW,
        readOnly: true,
      },
    ],
    []
  );

  return (
    <div className="mx-auto flex max-w-[1680px] flex-col gap-3 px-4 py-4 lg:h-[calc(100vh-3.5rem)] lg:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1 text-xs">
            <button
              type="button"
              onClick={() => {
                setSandboxMode("go");
                setResult(null);
              }}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold transition-colors ${
                sandboxMode === "go"
                  ? "bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Terminal className="h-3.5 w-3.5" />
              Go 1.26
            </button>
            <button
              type="button"
              onClick={() => {
                setSandboxMode("sql");
                setResult(null);
              }}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold transition-colors ${
                sandboxMode === "sql"
                  ? "bg-[var(--accent-go-soft)] text-[var(--accent-go)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              Live SQL
            </button>
            <button
              type="button"
              onClick={() => {
                setSandboxMode("ts");
                setResult(null);
              }}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold transition-colors ${
                sandboxMode === "ts"
                  ? "bg-[var(--accent-crimson-soft)] text-[var(--accent-crimson)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              TS + Zod
            </button>
          </div>

          <p className="text-xs text-[var(--text-secondary)]">
            {sandboxMode === "go"
              ? "Запуск через локальный Go 1.26 (go run / go test -race, pgx/v5 и grpc)."
              : sandboxMode === "sql"
                ? "Выполнение SELECT, CTE, WINDOW, UPSERT и EXPLAIN на живых таблицах."
                : "Запуск TypeScript на Bun с установленным zod и Web Request/Response!"}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {sandboxMode === "go" &&
            SANDBOX_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setSelectedGoId(tpl.id);
                  setGoCode(tpl.code);
                  setResult(null);
                }}
                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  tpl.id === selectedGoId
                    ? "border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Sparkles className="h-3 w-3 text-[var(--accent-primary)]" />
                {tpl.title}
              </button>
            ))}

          {sandboxMode === "sql" &&
            SQL_SANDBOX_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setSelectedSqlId(tpl.id);
                  setSqlCode(tpl.code);
                  setResult(null);
                }}
                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  tpl.id === selectedSqlId
                    ? "border-[var(--accent-go-border)] bg-[var(--accent-go-soft)] text-[var(--accent-go)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Table2 className="h-3 w-3 text-[var(--accent-go)]" />
                {tpl.title}
              </button>
            ))}

          {sandboxMode === "ts" &&
            TS_SANDBOX_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setSelectedTsId(tpl.id);
                  setTsCode(tpl.code);
                  setResult(null);
                }}
                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  tpl.id === selectedTsId
                    ? "border-[var(--accent-crimson-border)] bg-[var(--accent-crimson-soft)] text-[var(--accent-crimson)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Layers className="h-3 w-3 text-[var(--accent-crimson)]" />
                {tpl.title}
              </button>
            ))}
        </div>
      </div>

      <div className="min-h-[600px] flex-1">
        <VSCodeWorkspace
          entryFile={
            sandboxMode === "go" ? "main.go" : sandboxMode === "sql" ? "query.sql" : "main.ts"
          }
          language={
            sandboxMode === "go" ? "go" : sandboxMode === "sql" ? "sql" : "typescript"
          }
          code={activeCode}
          onChange={(next) => {
            if (sandboxMode === "go") setGoCode(next);
            else if (sandboxMode === "sql") setSqlCode(next);
            else setTsCode(next);
          }}
          onReset={() => {
            if (sandboxMode === "go") {
              setGoCode((SANDBOX_TEMPLATES.find((t) => t.id === selectedGoId) ?? SANDBOX_TEMPLATES[0]).code);
            } else if (sandboxMode === "sql") {
              setSqlCode((SQL_SANDBOX_TEMPLATES.find((t) => t.id === selectedSqlId) ?? SQL_SANDBOX_TEMPLATES[0]).code);
            } else {
              setTsCode((TS_SANDBOX_TEMPLATES.find((t) => t.id === selectedTsId) ?? TS_SANDBOX_TEMPLATES[0]).code);
            }
          }}
          onRun={handleRun}
          running={running}
          result={result}
          referenceFiles={sandboxMode === "sql" ? sqlRefs : []}
          defaultRace={sandboxMode === "go" && selectedGoId === "race-demo"}
          allowRaceToggle={sandboxMode === "go"}
          runLabel={
            sandboxMode === "go"
              ? "Запустить Go"
              : sandboxMode === "sql"
                ? "Выполнить SQL"
                : "Запустить TS"
          }
        />
      </div>
    </div>
  );
}
