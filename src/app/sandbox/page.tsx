"use client";

import React, { useCallback, useState } from "react";
import { Sparkles, Terminal } from "lucide-react";
import { VSCodeWorkspace } from "@/components/VSCodeWorkspace";
import { SANDBOX_TEMPLATES } from "@/data/cheatsheets";
import type { RunResult } from "@/types/course";

export default function SandboxPage() {
  const [selectedId, setSelectedId] = useState(SANDBOX_TEMPLATES[0].id);
  const [code, setCode] = useState(SANDBOX_TEMPLATES[0].code);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);

  const selectTemplate = (id: string) => {
    const tpl = SANDBOX_TEMPLATES.find((t) => t.id === id);
    if (!tpl) return;
    setSelectedId(tpl.id);
    setCode(tpl.code);
    setResult(null);
  };

  const handleRun = useCallback(
    async (enableRace: boolean) => {
      setRunning(true);
      try {
        const res = await fetch("/api/go/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "sandbox",
            code,
            enableRace,
          }),
        });
        const data = (await res.json()) as RunResult;
        setResult(data);
      } catch (err) {
        setResult({
          ok: false,
          passedAll: false,
          mode: "sandbox",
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
    [code]
  );

  const currentTpl = SANDBOX_TEMPLATES.find((t) => t.id === selectedId) ?? SANDBOX_TEMPLATES[0];

  return (
    <div className="mx-auto flex max-w-[1680px] flex-col gap-3 px-4 py-4 lg:h-[calc(100vh-3.5rem)] lg:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
        <div>
          <h1 className="flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
            <Terminal className="h-4 w-4 text-[var(--accent-primary)]" />
            Свободная песочница Go 1.26
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Пиши <code className="font-mono text-[var(--accent-go)]">package main</code> (запустится{" "}
            <code className="font-mono">go run</code>) или{" "}
            <code className="font-mono text-[var(--accent-success)]">func TestXxx(t *testing.T)</code>{" "}
            (<code className="font-mono">go test -v</code>). Подключены локальные{" "}
            <code className="font-mono">pgx/v5</code> и <code className="font-mono">grpc</code>.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SANDBOX_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => selectTemplate(tpl.id)}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                tpl.id === selectedId
                  ? "border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Sparkles className="h-3 w-3 text-[var(--accent-primary)]" />
              {tpl.title}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-[600px] flex-1">
        <VSCodeWorkspace
          entryFile="main.go"
          language="go"
          code={code}
          onChange={setCode}
          onReset={() => setCode(currentTpl.code)}
          onRun={handleRun}
          running={running}
          result={result}
          defaultRace={selectedId === "race-demo"}
          allowRaceToggle={true}
          runLabel="Запустить Go"
        />
      </div>
    </div>
  );
}
