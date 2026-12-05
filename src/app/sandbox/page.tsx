"use client";

import React, { useCallback, useMemo, useState } from "react";
import { Sparkles, Table2, Terminal } from "lucide-react";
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
    code: `-- Проверь план выполнения любого запроса!
EXPLAIN QUERY PLAN
SELECT u.name, o.amount_minor
FROM users u
JOIN orders o ON o.user_id = u.id
WHERE o.status = 'paid';
`,
  },
];

const SQL_SANDBOX_SCHEMA_PREVIEW = `-- Доступные таблицы в SQL-песочнице:
-- users(id, name, email, tier, created_at)
-- orders(id, user_id, status, amount_minor, created_at)
-- ledger_entries(id, account_id, delta, created_at)

-- Пример данных:
-- users: 1 Алиса (pro), 2 Борис (free), 3 Вера (pro), 4 Глеб (free)
-- orders: 101..105 (paid / canceled / pending)
-- ledger_entries: проводки по счетам 10 и 20
`;

export default function SandboxPage() {
  const [sandboxMode, setSandboxMode] = useState<"go" | "sql">("go");
  const [selectedGoId, setSelectedGoId] = useState(SANDBOX_TEMPLATES[0].id);
  const [selectedSqlId, setSelectedSqlId] = useState(SQL_SANDBOX_TEMPLATES[0].id);
  const [goCode, setGoCode] = useState(SANDBOX_TEMPLATES[0].code);
  const [sqlCode, setSqlCode] = useState(SQL_SANDBOX_TEMPLATES[0].code);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);

  const selectGoTemplate = (id: string) => {
    const tpl = SANDBOX_TEMPLATES.find((t) => t.id === id);
    if (!tpl) return;
    setSelectedGoId(tpl.id);
    setGoCode(tpl.code);
    setResult(null);
  };

  const selectSqlTemplate = (id: string) => {
    const tpl = SQL_SANDBOX_TEMPLATES.find((t) => t.id === id);
    if (!tpl) return;
    setSelectedSqlId(tpl.id);
    setSqlCode(tpl.code);
    setResult(null);
  };

  const activeCode = sandboxMode === "go" ? goCode : sqlCode;

  const handleRun = useCallback(
    async (enableRace: boolean) => {
      setRunning(true);
      try {
        const res = await fetch("/api/go/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: sandboxMode === "go" ? "sandbox" : "sql-sandbox",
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
          mode: sandboxMode === "go" ? "sandbox" : "sql-sandbox",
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
          </div>

          <p className="text-xs text-[var(--text-secondary)]">
            {sandboxMode === "go"
              ? "Пиши package main (go run) или func TestXxx (go test -v -race). Доступны pgx/v5 и grpc."
              : "Выполняй любые SELECT, CTE, WINDOW, UPSERT и EXPLAIN на предзагруженных таблицах!"}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {sandboxMode === "go"
            ? SANDBOX_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => selectGoTemplate(tpl.id)}
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    tpl.id === selectedGoId
                      ? "border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Sparkles className="h-3 w-3 text-[var(--accent-primary)]" />
                  {tpl.title}
                </button>
              ))
            : SQL_SANDBOX_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => selectSqlTemplate(tpl.id)}
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    tpl.id === selectedSqlId
                      ? "border-[var(--accent-go-border)] bg-[var(--accent-go-soft)] text-[var(--accent-go)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Table2 className="h-3 w-3 text-[var(--accent-go)]" />
                  {tpl.title}
                </button>
              ))}
        </div>
      </div>

      <div className="min-h-[600px] flex-1">
        <VSCodeWorkspace
          entryFile={sandboxMode === "go" ? "main.go" : "query.sql"}
          language={sandboxMode === "go" ? "go" : "sql"}
          code={activeCode}
          onChange={(next) => (sandboxMode === "go" ? setGoCode(next) : setSqlCode(next))}
          onReset={() => {
            if (sandboxMode === "go") {
              const tpl = SANDBOX_TEMPLATES.find((t) => t.id === selectedGoId) ?? SANDBOX_TEMPLATES[0];
              setGoCode(tpl.code);
            } else {
              const tpl =
                SQL_SANDBOX_TEMPLATES.find((t) => t.id === selectedSqlId) ?? SQL_SANDBOX_TEMPLATES[0];
              setSqlCode(tpl.code);
            }
          }}
          onRun={handleRun}
          running={running}
          result={result}
          referenceFiles={sandboxMode === "sql" ? sqlRefs : []}
          defaultRace={sandboxMode === "go" && selectedGoId === "race-demo"}
          allowRaceToggle={sandboxMode === "go"}
          runLabel={sandboxMode === "go" ? "Запустить Go" : "Выполнить SQL"}
        />
      </div>
    </div>
  );
}
