"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { renderInlineCode } from "@/components/TaskWorkbench";
import { useProgress } from "@/context/ProgressContext";
import { useTheme } from "@/context/ThemeContext";
import { DIFFICULTY_DISPLAY } from "@/data/course";
import type { CourseModule, CourseTask } from "@/types/course";

interface ModuleTheoryViewProps {
  courseModule: CourseModule;
  tasks: CourseTask[];
  nextModule: CourseModule | null;
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
    >
      {copied ? (
        <Check className="h-3 w-3 text-[var(--accent-success)]" />
      ) : (
        <Copy className="h-3 w-3" />
      )}
      {copied ? "Скопировано" : "Копировать"}
    </button>
  );
}

export function ModuleTheoryView({ courseModule, tasks, nextModule }: ModuleTheoryViewProps) {
  const { completedTasks, getModuleProgress } = useProgress();
  const { theme } = useTheme();
  const progress = getModuleProgress(courseModule.slug);
  const firstUnsolved = tasks.find((t) => !completedTasks.has(t.id)) ?? tasks[0];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 lg:px-6">
      <Link
        href="/"
        className="mb-5 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--accent-primary)]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Назад к карте курса
      </Link>

      {/* Module Hero */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 lg:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] px-3 py-0.5 text-xs font-semibold text-[var(--accent-primary)]">
                Модуль {courseModule.order}
              </span>
              <span className="flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-0.5 text-xs text-[var(--text-secondary)]">
                <Clock className="h-3 w-3 text-[var(--text-muted)]" />
                {courseModule.estimatedHours}
              </span>
              <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-0.5 font-mono text-xs text-[var(--text-secondary)]">
                {progress.done}/{progress.total} задач решено
              </span>
            </div>

            <h1 className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)] lg:text-3xl">
              {courseModule.title}
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)] lg:text-base">
              {courseModule.description}
            </p>

            <div className="mt-4 flex flex-wrap gap-1.5">
              {courseModule.skills.map((skill) => (
                <span
                  key={skill}
                  className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 font-mono text-xs text-[var(--text-secondary)]"
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>

          {firstUnsolved && (
            <Link
              href={`/tasks/${firstUnsolved.id}`}
              className="flex shrink-0 items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-3 text-sm font-semibold transition-colors hover:bg-[var(--accent-primary-hover)]"
              style={{ color: theme === "light" ? "#fbf9f5" : "#181613" }}
            >
              <Code2 className="h-4 w-4" />
              {progress.done > 0 ? "Продолжить практику" : "Перейти к практике"}
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>

        {/* Table of Contents */}
        <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-4 text-xs">
          <span className="text-[var(--text-muted)]">Разделы:</span>
          {courseModule.theory.map((block, i) => (
            <a
              key={block.id}
              href={`#${block.id}`}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-primary-border)] hover:text-[var(--accent-primary)]"
            >
              {i + 1}. {block.badge ? `[${block.badge}] ` : ""}
              {block.title.split(":")[0]}
            </a>
          ))}
          <a
            href="#module-tasks"
            className="rounded-lg border border-[var(--accent-success-border)] bg-[var(--accent-success-soft)] px-2.5 py-1 font-semibold text-[var(--accent-success)] hover:brightness-105"
          >
            Практика ({tasks.length}) ↓
          </a>
        </div>
      </div>

      {/* Deep Theory Sections */}
      <div className="mt-8 space-y-8">
        {courseModule.theory.map((block, idx) => (
          <section
            key={block.id}
            id={block.id}
            className="scroll-mt-20 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 lg:p-8"
          >
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] font-mono text-xs font-bold text-[var(--accent-primary)]">
                {idx + 1}
              </span>
              {block.badge && (
                <span className="rounded-md border border-[var(--accent-go-border)] bg-[var(--accent-go-soft)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--accent-go)]">
                  {block.badge}
                </span>
              )}
              {block.levelTag && (
                <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 text-xs text-[var(--text-secondary)]">
                  {block.levelTag}
                </span>
              )}
            </div>

            <h2 className="text-xl font-bold text-[var(--text-primary)] lg:text-2xl">
              {block.title}
            </h2>
            <p className="prose-inline-code mt-3 rounded-xl border-l-2 border-[var(--accent-primary)] bg-[var(--bg-subtle)] px-4 py-3 text-sm font-medium leading-relaxed text-[var(--text-primary)]">
              {renderInlineCode(block.summary)}
            </p>

            <div className="mt-5 space-y-4">
              {block.paragraphs.map((p, i) => (
                <p
                  key={i}
                  className="prose-inline-code text-[15px] leading-[1.8] text-[var(--text-secondary)]"
                >
                  {renderInlineCode(p)}
                </p>
              ))}
            </div>

            {block.codeExample && (
              <div className="mt-6 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-code)]">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-2">
                  <span className="font-mono text-xs font-medium text-[var(--text-secondary)]">
                    {block.codeExample.filename}
                  </span>
                  <CopyButton text={block.codeExample.code} />
                </div>
                <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-6 text-[var(--text-primary)]">
                  {block.codeExample.code}
                </pre>
                {block.codeExample.caption && (
                  <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-2 text-xs text-[var(--text-muted)]">
                    {block.codeExample.caption}
                  </div>
                )}
              </div>
            )}

            {block.antiPattern && (
              <div className="mt-6 rounded-xl border border-[var(--accent-primary-border)] bg-[var(--bg-subtle)] p-4 lg:p-5">
                <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[var(--accent-primary)]">
                  <AlertTriangle className="h-4 w-4" />
                  Грабли продакшна: {block.antiPattern.title}
                </div>
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  <div className="overflow-hidden rounded-lg border border-[var(--accent-danger-border)] bg-[var(--bg-code)]">
                    <div className="border-b border-[var(--accent-danger-border)] bg-[var(--accent-danger-soft)] px-3 py-1.5 font-mono text-[11px] font-semibold text-[var(--accent-danger)]">
                      ✕ Как НЕ надо
                    </div>
                    <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)]">
                      {block.antiPattern.badCode}
                    </pre>
                  </div>
                  <div className="overflow-hidden rounded-lg border border-[var(--accent-success-border)] bg-[var(--bg-code)]">
                    <div className="border-b border-[var(--accent-success-border)] bg-[var(--accent-success-soft)] px-3 py-1.5 font-mono text-[11px] font-semibold text-[var(--accent-success)]">
                      ✓ Production Way
                    </div>
                    <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)]">
                      {block.antiPattern.goodCode}
                    </pre>
                  </div>
                </div>
                <p className="prose-inline-code mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {renderInlineCode(block.antiPattern.explanation)}
                </p>
              </div>
            )}

            {block.comparisonTable && (
              <div className="mt-6 overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
                <table className="w-full text-left text-xs sm:text-[13px]">
                  <thead className="bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                    <tr>
                      {block.comparisonTable.headers.map((h) => (
                        <th key={h} className="border-b border-[var(--border-subtle)] px-4 py-3 font-semibold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] bg-[var(--bg-subtle)]">
                    {block.comparisonTable.rows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-[var(--bg-elevated)]/60">
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className={`prose-inline-code px-4 py-3 ${
                              cIdx === 0
                                ? "font-semibold text-[var(--text-primary)]"
                                : "text-[var(--text-secondary)]"
                            }`}
                          >
                            {renderInlineCode(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {block.keyTakeaways && block.keyTakeaways.length > 0 && (
              <div className="mt-6 rounded-xl border border-[var(--accent-success-border)] bg-[var(--accent-success-soft)] p-4">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold tracking-wider text-[var(--accent-success)] uppercase">
                  <ShieldCheck className="h-4 w-4" />
                  Запомнить навсегда
                </div>
                <ul className="space-y-1.5">
                  {block.keyTakeaways.map((item, i) => (
                    <li
                      key={i}
                      className="prose-inline-code flex items-start gap-2 text-sm text-[var(--text-primary)]"
                    >
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-success)]" />
                      <span>{renderInlineCode(item)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        ))}
      </div>

      {/* Module Tasks */}
      <section id="module-tasks" className="mt-10 scroll-mt-20">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-bold text-[var(--text-primary)]">
              <Sparkles className="h-5 w-5 text-[var(--accent-primary)]" />
              Практические задания модуля ({tasks.length})
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Каждая задача открывается в редакторе с реальным компилятором Go, тестами и 3 уровнями подсказок.
            </p>
          </div>
          <span className="font-mono text-xs text-[var(--text-muted)]">
            Прогресс: {progress.done}/{progress.total} ({progress.percent}%)
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {tasks.map((task) => {
            const done = completedTasks.has(task.id);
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
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-[var(--text-muted)]">#{task.order}</span>
                      {task.levelBadge && (
                        <span className="rounded border border-[var(--accent-go-border)] bg-[var(--accent-go-soft)] px-2 py-0.5 font-mono text-[11px] text-[var(--accent-go)]">
                          {task.levelBadge}
                        </span>
                      )}
                      {task.enableRaceFlag && (
                        <span className="rounded border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--accent-primary)]">
                          -race
                        </span>
                      )}
                    </div>
                    {done ? (
                      <CheckCircle2 className="h-5 w-5 text-[var(--accent-success)]" />
                    ) : (
                      <span className="font-mono text-xs text-[var(--accent-primary)]">+{task.xp} XP</span>
                    )}
                  </div>

                  <h3 className="text-base font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)]">
                    {task.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {task.subtitle}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-xs">
                  <div className="flex items-center gap-2 text-[var(--text-muted)]">
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>~{task.estimatedMinutes} мин</span>
                    <span>·</span>
                    <span className={`rounded border px-1.5 py-0.2 text-[10px] font-semibold ${DIFFICULTY_DISPLAY[task.difficulty].cls}`}>
                      {DIFFICULTY_DISPLAY[task.difficulty].label}
                    </span>
                  </div>
                  <span className="flex items-center gap-1 font-semibold text-[var(--accent-primary)] transition-transform group-hover:translate-x-0.5">
                    {done ? "Открыть код" : "Решать"}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>

        {nextModule && (
          <div className="mt-8 flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div>
              <div className="text-xs text-[var(--text-muted)]">Следующий модуль</div>
              <div className="text-base font-bold text-[var(--text-primary)]">
                Модуль {nextModule.order}: {nextModule.title}
              </div>
            </div>
            <Link
              href={`/modules/${nextModule.slug}`}
              className="flex items-center gap-1.5 rounded-xl border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] px-4 py-2 text-sm font-semibold text-[var(--accent-primary)] hover:brightness-105"
            >
              Перейти
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
