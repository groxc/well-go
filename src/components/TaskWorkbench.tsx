"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  Lightbulb,
  ListChecks,
  Sparkles,
  Trophy,
} from "lucide-react";
import { VSCodeWorkspace } from "@/components/VSCodeWorkspace";
import { useProgress } from "@/context/ProgressContext";
import type { CourseModule, CourseTask, RunResult, TaskFile } from "@/types/course";

interface TaskWorkbenchProps {
  task: CourseTask;
  courseModule: CourseModule;
  prevTask: CourseTask | null;
  nextTask: CourseTask | null;
}

const DIFFICULTY_META: Record<CourseTask["difficulty"], { label: string; cls: string }> = {
  middle: {
    label: "Middle",
    cls: "border-[var(--accent-go-border)] bg-[var(--accent-go-soft)] text-[var(--accent-go)]",
  },
  "middle-plus": {
    label: "Middle+",
    cls: "border-[var(--accent-success-border)] bg-[var(--accent-success-soft)] text-[var(--accent-success)]",
  },
  senior: {
    label: "Senior",
    cls: "border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]",
  },
  staff: {
    label: "Staff",
    cls: "border-[var(--accent-plum-border)] bg-[var(--accent-plum-soft)] text-[var(--accent-plum)]",
  },
};

export function TaskWorkbench({ task, courseModule, prevTask, nextTask }: TaskWorkbenchProps) {
  const {
    hydrated,
    completedTasks,
    markTaskCompleted,
    getSavedCode,
    saveCode,
    resetTaskCode,
    getUnlockedHints,
    unlockHint,
    setLastTask,
  } = useProgress();

  const [code, setCode] = useState<string>(task.starterCode);
  const [running, setRunning] = useState<boolean>(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [leftTab, setLeftTab] = useState<"brief" | "hints" | "solution">("brief");
  const [solutionRevealed, setSolutionRevealed] = useState<boolean>(false);
  const [justSolved, setJustSolved] = useState<boolean>(false);

  const isCompleted = completedTasks.has(task.id);
  const unlockedHints = getUnlockedHints(task.id);

  useEffect(() => {
    if (!hydrated) return;
    setCode(getSavedCode(task.id, task.starterCode));
    setResult(null);
    setJustSolved(false);
    setSolutionRevealed(false);
    setLeftTab("brief");
    setLastTask(task.id);
  }, [hydrated, task.id, task.starterCode, getSavedCode, setLastTask]);

  const handleCodeChange = useCallback(
    (next: string) => {
      setCode(next);
      saveCode(task.id, next);
    },
    [saveCode, task.id]
  );

  const handleReset = useCallback(() => {
    resetTaskCode(task.id);
    setCode(task.starterCode);
    setResult(null);
  }, [resetTaskCode, task.id, task.starterCode]);

  const handleRun = useCallback(
    async (enableRace: boolean) => {
      setRunning(true);
      try {
        const res = await fetch("/api/go/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "task",
            taskId: task.id,
            code,
            enableRace,
          }),
        });
        const data = (await res.json()) as RunResult;
        setResult(data);
        if (data.passedAll) {
          if (!completedTasks.has(task.id)) {
            setJustSolved(true);
          }
          markTaskCompleted(task.id);
        }
      } catch (err) {
        setResult({
          ok: false,
          passedAll: false,
          mode: task.kind,
          durationMs: 0,
          tests: [],
          stdout: "",
          stderr: err instanceof Error ? err.message : "Ошибка сети при запуске тестов",
          diagnostics: [],
        });
      } finally {
        setRunning(false);
      }
    },
    [code, completedTasks, markTaskCompleted, task.id, task.kind]
  );

  const referenceFiles = useMemo<TaskFile[]>(() => {
    const files: TaskFile[] = [...(task.referenceFiles ?? [])];
    if (task.goTestCode) {
      files.push({
        name: "solution_test.go",
        language: "go",
        content: task.goTestCode,
        readOnly: true,
      });
    }
    return files;
  }, [task.referenceFiles, task.goTestCode]);

  const diffMeta = DIFFICULTY_META[task.difficulty];

  return (
    <div className="mx-auto flex max-w-[1680px] flex-col gap-3 px-3 py-3 lg:h-[calc(100vh-3.5rem)] lg:px-5">
      {/* Top Breadcrumb & Task Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Link
            href={`/modules/${courseModule.slug}`}
            className="flex items-center gap-1 text-[var(--text-secondary)] transition-colors hover:text-[var(--accent-primary)]"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>
              Модуль {courseModule.order}: {courseModule.shortTitle}
            </span>
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          <span className="font-semibold text-[var(--text-primary)]">{task.title}</span>
          {task.levelBadge && (
            <span className="rounded-md border border-[var(--accent-go-border)] bg-[var(--accent-go-soft)] px-2 py-0.5 font-mono text-[11px] text-[var(--accent-go)]">
              {task.levelBadge}
            </span>
          )}
          <span className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${diffMeta.cls}`}>
            {diffMeta.label}
          </span>
          <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] text-[var(--accent-primary)]">
            +{task.xp} XP
          </span>
          {isCompleted && (
            <span className="flex items-center gap-1 rounded-md border border-[var(--accent-success-border)] bg-[var(--accent-success-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-success)]">
              <CheckCircle2 className="h-3 w-3" />
              Решено
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {prevTask && (
            <Link
              href={`/tasks/${prevTask.id}`}
              className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Назад</span>
            </Link>
          )}
          {nextTask && (
            <Link
              href={`/tasks/${nextTask.id}`}
              className={`flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                isCompleted
                  ? "border border-[var(--accent-success-border)] bg-[var(--accent-success-soft)] text-[var(--accent-success)] hover:brightness-105"
                  : "border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--accent-primary-border)] hover:text-[var(--accent-primary)]"
              }`}
            >
              <span>Следующая</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* Main Split Workbench */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-12">
        {/* Left Pane: Scenario, Requirements, Hints & Solution */}
        <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:col-span-5">
          <div className="flex border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 pt-2">
            <button
              type="button"
              onClick={() => setLeftTab("brief")}
              className={`flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
                leftTab === "brief"
                  ? "border-[var(--accent-primary)] text-[var(--text-primary)]"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <ListChecks className="h-3.5 w-3.5 text-[var(--accent-go)]" />
              Условие
            </button>

            <button
              type="button"
              onClick={() => setLeftTab("hints")}
              className={`flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
                leftTab === "hints"
                  ? "border-[var(--accent-primary)] text-[var(--text-primary)]"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Lightbulb className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              Подсказки ({unlockedHints.length}/{task.hints.length})
            </button>

            <button
              type="button"
              onClick={() => setLeftTab("solution")}
              className={`flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
                leftTab === "solution"
                  ? "border-[var(--accent-success)] text-[var(--text-primary)]"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent-success)]" />
              Эталон
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            {justSolved && (
              <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-[var(--accent-success-border)] bg-[var(--accent-success-soft)] p-3.5">
                <div className="flex items-center gap-2.5">
                  <Trophy className="h-5 w-5 text-[var(--accent-success)]" />
                  <div>
                    <p className="text-sm font-bold text-[var(--text-primary)]">
                      Задача решена! +{task.xp} XP
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Все тесты пройдены. Сравни код с эталоном или переходи дальше.
                    </p>
                  </div>
                </div>
                {nextTask && (
                  <Link
                    href={`/tasks/${nextTask.id}`}
                    className="shrink-0 rounded-lg border border-[var(--accent-success-border)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-bold text-[var(--accent-success)] hover:brightness-105"
                  >
                    Дальше →
                  </Link>
                )}
              </div>
            )}

            {leftTab === "brief" && (
              <div className="space-y-5">
                <div>
                  <h1 className="text-lg font-bold text-[var(--text-primary)]">{task.title}</h1>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">{task.subtitle}</p>
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4">
                  <h2 className="mb-2 text-xs font-bold tracking-wider text-[var(--accent-primary)] uppercase">
                    Боевой сценарий
                  </h2>
                  <p className="prose-inline-code text-sm leading-relaxed text-[var(--text-primary)]">
                    {renderInlineCode(task.scenario)}
                  </p>
                </div>

                <div>
                  <h2 className="mb-2.5 text-xs font-bold tracking-wider text-[var(--text-secondary)] uppercase">
                    Технические требования
                  </h2>
                  <ul className="space-y-2.5">
                    {task.requirements.map((req, idx) => (
                      <li
                        key={idx}
                        className="prose-inline-code flex items-start gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 p-3 text-sm leading-relaxed text-[var(--text-secondary)]"
                      >
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] font-mono text-[11px] font-bold text-[var(--accent-primary)]">
                          {idx + 1}
                        </span>
                        <span>{renderInlineCode(req)}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-2">
                  {task.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-muted)]"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5 text-xs text-[var(--text-secondary)]">
                  <strong className="text-[var(--text-primary)]">Подсказка:</strong> открой вкладку{" "}
                  <code className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[var(--accent-go)]">
                    {task.goTestCode ? "solution_test.go" : task.referenceFiles?.[0]?.name ?? task.entryFile}
                  </code>{" "}
                  в редакторе справа, чтобы видеть точные тесты, или вернись к{" "}
                  <Link
                    href={`/modules/${courseModule.slug}`}
                    className="font-medium text-[var(--accent-primary)] underline underline-offset-2"
                  >
                    теории модуля
                  </Link>
                  .
                </div>
              </div>
            )}

            {leftTab === "hints" && (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                  Подсказки открываются постепенно: от направления (Уровень 1) до фрагмента кода (Уровень 3).
                </p>
                {task.hints.map((hint) => {
                  const isOpen = unlockedHints.includes(hint.level);
                  return (
                    <div
                      key={hint.level}
                      className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]"
                    >
                      <button
                        type="button"
                        onClick={() => unlockHint(task.id, hint.level)}
                        className="flex w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-[var(--bg-elevated)]"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] font-mono text-xs font-bold text-[var(--accent-primary)]">
                            {hint.level}
                          </span>
                          <div>
                            <div className="text-sm font-semibold text-[var(--text-primary)]">
                              {hint.title}
                            </div>
                            {!isOpen && (
                              <div className="text-[11px] text-[var(--text-muted)]">
                                Нажми, чтобы открыть подсказку уровня {hint.level}
                              </div>
                            )}
                          </div>
                        </div>
                        {isOpen ? (
                          <Eye className="h-4 w-4 text-[var(--accent-success)]" />
                        ) : (
                          <EyeOff className="h-4 w-4 text-[var(--text-muted)]" />
                        )}
                      </button>

                      {isOpen && (
                        <div className="border-t border-[var(--border-subtle)] px-4 py-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                          <p className="prose-inline-code whitespace-pre-line">
                            {renderInlineCode(hint.content)}
                          </p>
                          {hint.codeSnippet && (
                            <pre className="mt-3 overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-code)] p-3 font-mono text-xs text-[var(--text-primary)]">
                              {hint.codeSnippet}
                            </pre>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {leftTab === "solution" && (
              <div className="space-y-4">
                {!solutionRevealed && !isCompleted ? (
                  <div className="rounded-xl border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] p-5 text-center">
                    <Lightbulb className="mx-auto mb-2 h-7 w-7 text-[var(--accent-primary)]" />
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      Открыть эталонное решение?
                    </h3>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      Лучше сначала попробовать подсказки, но если хочешь разобрать идиоматику — смело открывай.
                    </p>
                    <button
                      type="button"
                      onClick={() => setSolutionRevealed(true)}
                      className="mt-4 rounded-lg border border-[var(--accent-primary-border)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--accent-primary)] hover:bg-[var(--bg-elevated)]"
                    >
                      Показать решение и разбор
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="rounded-xl border border-[var(--accent-success-border)] bg-[var(--accent-success-soft)] p-4">
                      <h3 className="mb-1 text-xs font-bold tracking-wider text-[var(--accent-success)] uppercase">
                        Почему именно так
                      </h3>
                      <p className="prose-inline-code text-sm leading-relaxed text-[var(--text-primary)]">
                        {renderInlineCode(task.solutionExplanation)}
                      </p>
                    </div>

                    <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-code)]">
                      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
                        <span className="font-mono text-xs text-[var(--text-secondary)]">
                          {task.entryFile} (эталон)
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCodeChange(task.solutionCode)}
                          className="rounded-md border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] px-2.5 py-1 text-xs font-medium text-[var(--accent-primary)] hover:brightness-105"
                        >
                          Вставить в редактор
                        </button>
                      </div>
                      <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-[var(--text-primary)]">
                        {task.solutionCode}
                      </pre>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Pane: Mini VS Code IDE */}
        <div className="min-h-[600px] lg:col-span-7 lg:min-h-0">
          <VSCodeWorkspace
            entryFile={task.entryFile}
            language={task.language}
            code={code}
            onChange={handleCodeChange}
            onReset={handleReset}
            onRun={handleRun}
            running={running}
            result={result}
            referenceFiles={referenceFiles}
            defaultRace={Boolean(task.enableRaceFlag)}
            allowRaceToggle={task.language === "go"}
            runLabel={task.kind === "go-test" ? "Запустить go test" : "Проверить контракт"}
          />
        </div>
      </div>
    </div>
  );
}

/** Lightweight inline renderer for `code` and **bold** inside Russian prose */
export function renderInlineCode(text: string): React.ReactNode {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("`") && part.endsWith("`")) {
      return <code key={i}>{part.slice(1, -1)}</code>;
    }
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold text-[var(--text-primary)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}
