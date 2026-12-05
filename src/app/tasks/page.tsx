"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Code2, Flame, Search } from "lucide-react";
import { useProgress } from "@/context/ProgressContext";
import { COURSES, DIFFICULTY_DISPLAY, MODULES, TASKS } from "@/data/course";
import type { CourseId } from "@/types/course";

export default function TasksCatalogPage() {
  const { completedTasks } = useProgress();
  const [query, setQuery] = useState("");
  const [courseFilter, setCourseFilter] = useState<"all" | CourseId>("all");
  const [moduleFilter, setModuleFilter] = useState<string>("all");
  const [diffFilter, setDiffFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "todo" | "done">("all");

  const moduleMap = useMemo(() => new Map(MODULES.map((m) => [m.slug, m])), []);
  const visibleModules = useMemo(
    () =>
      courseFilter === "all"
        ? MODULES
        : MODULES.filter((m) => (m.courseId ?? "go-backend") === courseFilter),
    [courseFilter]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TASKS.filter((t) => {
      if (courseFilter !== "all" && (t.courseId ?? "go-backend") !== courseFilter) return false;
      if (moduleFilter !== "all" && t.moduleSlug !== moduleFilter) return false;
      if (diffFilter !== "all" && t.difficulty !== diffFilter) return false;
      const done = completedTasks.has(t.id);
      if (statusFilter === "done" && !done) return false;
      if (statusFilter === "todo" && done) return false;
      if (q) {
        const hay = `${t.title} ${t.subtitle} ${t.levelBadge ?? ""} ${t.tags.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [query, courseFilter, moduleFilter, diffFilter, statusFilter, completedTasks]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 lg:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-extrabold text-[var(--text-primary)] lg:text-3xl">
            <Code2 className="h-7 w-7 text-[var(--accent-primary)]" />
            Банк боевых заданий ({TASKS.length})
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            От уровня Студент и Junior до Senior/Staff — Go Backend, SQL для Go и Next.js + Zod/gRPC ({TASKS.length} задач).
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 font-mono text-xs text-[var(--text-secondary)]">
          Выполнено:{" "}
          <span className="font-bold text-[var(--accent-success)]">{completedTasks.size}</span> / {TASKS.length}
        </div>
      </div>

      {/* Course switcher pills */}
      <div className="mb-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setCourseFilter("all");
            setModuleFilter("all");
          }}
          className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
            courseFilter === "all"
              ? "border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
              : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          Все курсы ({TASKS.length})
        </button>
        {COURSES.map((c) => {
          const cnt = TASKS.filter((t) => (t.courseId ?? "go-backend") === c.id).length;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setCourseFilter(c.id);
                setModuleFilter("all");
              }}
              className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                courseFilter === c.id
                  ? "border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {c.shortTitle} ({cnt})
            </button>
          );
        })}
      </div>

      {/* Filters Toolbar */}
      <div className="mb-6 space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск: pgx, PgBouncer, LEFT JOIN, ROW_NUMBER, EXPLAIN, gRPC..."
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] py-2 pr-3 pl-9 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1 text-xs">
            {(
              [
                ["all", "Все"],
                ["todo", "Осталось"],
                ["done", "Решено"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`rounded-lg px-3 py-1.5 font-medium transition-colors ${
                  statusFilter === val
                    ? "bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            value={diffFilter}
            onChange={(e) => setDiffFilter(e.target.value)}
            className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          >
            <option value="all">Любая сложность</option>
            <option value="student">Студент</option>
            <option value="junior">Junior</option>
            <option value="junior-plus">Junior+</option>
            <option value="middle">Middle</option>
            <option value="middle-plus">Middle+</option>
            <option value="senior">Senior</option>
            <option value="staff">Staff</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setModuleFilter("all")}
            className={`rounded-lg border px-3 py-1 text-xs font-medium transition-colors ${
              moduleFilter === "all"
                ? "border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            Все модули
          </button>
          {visibleModules.map((m) => (
            <button
              key={m.slug}
              type="button"
              onClick={() => setModuleFilter(m.slug)}
              className={`rounded-lg border px-3 py-1 text-xs font-medium transition-colors ${
                moduleFilter === m.slug
                  ? "border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {m.courseId === "sql-for-go"
                ? `SQL-${m.order}`
                : m.courseId === "nextjs-go"
                  ? `Next-${m.order}`
                  : `Go-${m.order}`}: {m.shortTitle}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-12 text-center text-[var(--text-muted)]">
          Ничего не найдено по текущему фильтру. Попробуй сбросить поиск.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((task) => {
            const done = completedTasks.has(task.id);
            const mod = moduleMap.get(task.moduleSlug);
            const diff = DIFFICULTY_DISPLAY[task.difficulty];
            return (
              <Link
                key={task.id}
                href={`/tasks/${task.id}`}
                className={`group flex flex-col justify-between rounded-xl border p-5 transition-colors ${
                  done
                    ? "border-[var(--accent-success-border)] bg-[var(--accent-success-soft)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-primary-border)] hover:bg-[var(--bg-elevated)]"
                }`}
              >
                <div>
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {mod && (
                        <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                          {mod.courseId === "sql-for-go"
                            ? `SQL-${mod.order}`
                            : mod.courseId === "nextjs-go"
                              ? `Next-${mod.order}`
                              : `Go-${mod.order}`} · {mod.shortTitle}
                        </span>
                      )}
                      {task.levelBadge && (
                        <span className="rounded border border-[var(--accent-go-border)] bg-[var(--accent-go-soft)] px-2 py-0.5 font-mono text-[10px] text-[var(--accent-go)]">
                          {task.levelBadge}
                        </span>
                      )}
                    </div>
                    {done ? (
                      <CheckCircle2 className="h-4 w-4 text-[var(--accent-success)]" />
                    ) : (
                      <span className="font-mono text-xs text-[var(--accent-primary)]">+{task.xp} XP</span>
                    )}
                  </div>

                  <h2 className="text-base font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)]">
                    {task.title}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {task.subtitle}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
                  <div className="flex items-center gap-1.5">
                    <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${diff.cls}`}>
                      {diff.label}
                    </span>
                    {task.enableRaceFlag && (
                      <span className="flex items-center gap-0.5 rounded border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--accent-primary)]">
                        <Flame className="h-2.5 w-2.5" />
                        race
                      </span>
                    )}
                  </div>
                  <span className="flex items-center gap-1 text-xs font-semibold text-[var(--accent-primary)]">
                    Открыть
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
