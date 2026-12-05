"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Code2,
  Cpu,
  Database,
  FileCode2,
  FileSpreadsheet,
  Globe,
  Layers,
  Play,
  Terminal,
  Zap,
} from "lucide-react";
import { useProgress } from "@/context/ProgressContext";
import { useTheme } from "@/context/ThemeContext";
import { MODULES, TASKS, getTaskById, getTasksByModule } from "@/data/course";
import type { CourseModule } from "@/types/course";

const MODULE_ICONS: Record<CourseModule["icon"], React.ComponentType<{ className?: string }>> = {
  cpu: Cpu,
  database: Database,
  globe: Globe,
  "file-code": FileCode2,
  zap: Zap,
};

const ACCENT_STYLES: Record<
  CourseModule["accent"],
  { iconCls: string; badgeCls: string; barColor: string }
> = {
  cyan: {
    iconCls: "bg-[var(--accent-go-soft)] text-[var(--accent-go)] border-[var(--accent-go-border)]",
    badgeCls: "bg-[var(--accent-go-soft)] text-[var(--accent-go)] border-[var(--accent-go-border)]",
    barColor: "var(--accent-go)",
  },
  blue: {
    iconCls: "bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] border-[var(--accent-primary-border)]",
    badgeCls: "bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] border-[var(--accent-primary-border)]",
    barColor: "var(--accent-primary)",
  },
  emerald: {
    iconCls: "bg-[var(--accent-success-soft)] text-[var(--accent-success)] border-[var(--accent-success-border)]",
    badgeCls: "bg-[var(--accent-success-soft)] text-[var(--accent-success)] border-[var(--accent-success-border)]",
    barColor: "var(--accent-success)",
  },
  amber: {
    iconCls: "bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] border-[var(--accent-primary-border)]",
    badgeCls: "bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] border-[var(--accent-primary-border)]",
    barColor: "var(--accent-primary)",
  },
  violet: {
    iconCls: "bg-[var(--accent-plum-soft)] text-[var(--accent-plum)] border-[var(--accent-plum-border)]",
    badgeCls: "bg-[var(--accent-plum-soft)] text-[var(--accent-plum)] border-[var(--accent-plum-border)]",
    barColor: "var(--accent-plum)",
  },
};

const PG_LEVELS = [
  {
    level: "Level 1",
    title: "database/sql + pgx/stdlib",
    desc: "Пул коннектов, PingContext, NullString, ErrNoRows, защита от SQLi и утечек rows",
    taskId: "m2-pg-level1-sql-pool",
  },
  {
    level: "Level 2",
    title: "Нативный pgx/v5 + pgxpool",
    desc: "Бинарный протокол, CollectRows[T], pgx.Batch, транзакции BeginTx и deadlock-free FOR UPDATE",
    taskId: "m2-pg-level2-pgxpool-batch",
  },
  {
    level: "Level 3",
    title: "sqlc / DBTX / TxManager / Queue",
    desc: "Динамический $N билдер, прокидывание Tx в context и воркеры FOR UPDATE SKIP LOCKED",
    taskId: "m2-pg-level3-dynamic-filter-txmanager",
  },
  {
    level: "Level 4",
    title: "PgBouncer + SQLSTATE Retry",
    desc: "Transaction pooling (SimpleProtocol), разбор pgconn.PgError 40001/40P01 и exponential backoff",
    taskId: "m2-pg-level4-pgbouncer-retry",
  },
];

export function CourseDashboard() {
  const { completedTasks, xp, totalXp, rank, lastTaskId, getModuleProgress, hydrated } = useProgress();
  const { theme } = useTheme();

  const totalDone = completedTasks.size;
  const overallPercent = Math.round((totalDone / TASKS.length) * 100);
  const resumeTask =
    (lastTaskId ? getTaskById(lastTaskId) : null) ??
    TASKS.find((t) => !completedTasks.has(t.id)) ??
    TASKS[0];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 lg:px-6">
      {/* Calm Editorial Hero */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 lg:p-10">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-8">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)]">
              <BookOpen className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              Практический курс Go 1.26 · реальный go test -race и спокойный редактор без отвлечений
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-4xl lg:text-[42px] lg:leading-[1.15]">
              Спокойная среда для глубокого{" "}
              <span className="text-[var(--accent-primary)]">Go Backend</span>
            </h1>
            <p className="mt-3.5 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
              Без «Hello World» — сразу к делу: internals{" "}
              <code className="rounded border border-[var(--accent-go-border)] bg-[var(--accent-go-soft)] px-1.5 py-0.5 font-mono text-xs text-[var(--accent-go)]">
                map / for / if
              </code>
              , подключение к{" "}
              <strong className="font-semibold text-[var(--text-primary)]">PostgreSQL по уровням 1 → 4</strong>,
              production{" "}
              <code className="rounded border border-[var(--accent-go-border)] bg-[var(--accent-go-soft)] px-1.5 py-0.5 font-mono text-xs text-[var(--accent-go)]">
                net/http
              </code>
              , контракты{" "}
              <code className="rounded border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] px-1.5 py-0.5 font-mono text-xs text-[var(--accent-primary)]">
                .proto
              </code>{" "}
              и микросервисы на{" "}
              <code className="rounded border border-[var(--accent-plum-border)] bg-[var(--accent-plum-soft)] px-1.5 py-0.5 font-mono text-xs text-[var(--accent-plum)]">
                gRPC
              </code>
              .
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href={`/tasks/${resumeTask.id}`}
                className="flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-3 text-sm font-semibold transition-colors hover:bg-[var(--accent-primary-hover)]"
                style={{ color: theme === "light" ? "#fbf9f5" : "#181613" }}
              >
                <Play className="h-4 w-4 fill-current" />
                {totalDone > 0 ? "Продолжить: " + resumeTask.title.slice(0, 32) : "Начать первую задачу"}
              </Link>
              <Link
                href="/modules/postgres-levels"
                className="flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-3 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-primary-border)] hover:bg-[var(--bg-elevated)]"
              >
                <Database className="h-4 w-4 text-[var(--accent-primary)]" />
                PostgreSQL L1–L4
              </Link>
              <Link
                href="/sandbox"
                className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-transparent px-4 py-3 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              >
                <Terminal className="h-4 w-4 text-[var(--accent-go)]" />
                Песочница Go
              </Link>
            </div>
          </div>

          {/* Progress Summary Card */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-5 lg:col-span-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                Твой прогресс
              </span>
              {hydrated && (
                <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${rank.badgeColor}`}>
                  {rank.title}
                </span>
              )}
            </div>

            <div className="mt-4 flex items-baseline justify-between">
              <div className="text-3xl font-extrabold text-[var(--text-primary)]">
                {hydrated ? totalDone : 0}
                <span className="text-lg font-medium text-[var(--text-muted)]"> / {TASKS.length}</span>
              </div>
              <div className="font-mono text-sm font-semibold text-[var(--accent-primary)]">
                {hydrated ? xp : 0} / {totalXp} XP
              </div>
            </div>

            <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
              <div
                className="h-full rounded-full bg-[var(--accent-success)] transition-all duration-500"
                style={{ width: `${hydrated ? overallPercent : 0}%` }}
              />
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[var(--border-subtle)] pt-4 text-center">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
                <div className="font-mono text-sm font-bold text-[var(--text-primary)]">5</div>
                <div className="text-[11px] text-[var(--text-muted)]">Модулей</div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
                <div className="font-mono text-sm font-bold text-[var(--accent-success)]">{TASKS.length}</div>
                <div className="text-[11px] text-[var(--text-muted)]">Заданий</div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
                <div className="font-mono text-sm font-bold text-[var(--accent-primary)]">81</div>
                <div className="text-[11px] text-[var(--text-muted)]">Подсказка</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PostgreSQL Levels 1 -> 4 Roadmap */}
      <section className="mt-8 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-[var(--accent-primary)] uppercase">
              <Database className="h-4 w-4" />
              Главный трек курса
            </div>
            <h2 className="mt-1 text-xl font-bold text-[var(--text-primary)]">
              Эволюция подключения к PostgreSQL: Level 1 → Level 4
            </h2>
          </div>
          <Link
            href="/modules/postgres-levels"
            className="flex items-center gap-1 text-xs font-semibold text-[var(--accent-primary)] hover:underline"
          >
            Вся теория по PG
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PG_LEVELS.map((item) => {
            const done = completedTasks.has(item.taskId);
            return (
              <Link
                key={item.level}
                href={`/tasks/${item.taskId}`}
                className="group flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4 transition-colors hover:border-[var(--accent-primary-border)] hover:bg-[var(--bg-elevated)]"
              >
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="rounded-md border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--accent-primary)]">
                      {item.level}
                    </span>
                    {done && <CheckCircle2 className="h-4 w-4 text-[var(--accent-success)]" />}
                  </div>
                  <h3 className="text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)]">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">{item.desc}</p>
                </div>
                <div className="mt-3 flex items-center gap-1 text-xs font-semibold text-[var(--accent-go)]">
                  Практика в редакторе
                  <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Curriculum Grid */}
      <section className="mt-10">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-2xl font-bold text-[var(--text-primary)]">
              <Layers className="h-5 w-5 text-[var(--accent-primary)]" />
              Программа курса (5 плотных модулей)
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Каждый модуль содержит теорию с антипаттернами «До / После» и серию практических задач в редакторе.
            </p>
          </div>
          <Link
            href="/tasks"
            className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]"
          >
            <Code2 className="h-4 w-4 text-[var(--accent-go)]" />
            Открыть все {TASKS.length} заданий
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {MODULES.map((mod) => {
            const Icon = MODULE_ICONS[mod.icon];
            const styles = ACCENT_STYLES[mod.accent];
            const prog = getModuleProgress(mod.slug);
            const modTasks = getTasksByModule(mod.slug);

            return (
              <div
                key={mod.slug}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 transition-colors hover:border-[var(--border-strong)]"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${styles.iconCls}`}>
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className={`rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${styles.badgeCls}`}>
                            Модуль {mod.order}
                          </span>
                          <span className="text-xs text-[var(--text-muted)]">{mod.estimatedHours}</span>
                        </div>
                        <h3 className="mt-1 text-lg font-bold text-[var(--text-primary)]">{mod.title}</h3>
                      </div>
                    </div>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
                    {mod.subtitle}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {mod.skills.map((s) => (
                      <span
                        key={s}
                        className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]"
                      >
                        {s}
                      </span>
                    ))}
                  </div>

                  <div className="mt-4 space-y-1.5">
                    {modTasks.map((t) => {
                      const done = completedTasks.has(t.id);
                      return (
                        <Link
                          key={t.id}
                          href={`/tasks/${t.id}`}
                          className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]"
                        >
                          <div className="flex items-center gap-2 truncate">
                            {done ? (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent-success)]" />
                            ) : (
                              <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--border-strong)]" />
                            )}
                            <span
                              className={
                                done
                                  ? "truncate text-[var(--text-muted)] line-through"
                                  : "truncate text-[var(--text-primary)]"
                              }
                            >
                              {t.title}
                            </span>
                          </div>
                          <span className="ml-2 shrink-0 font-mono text-[11px] text-[var(--text-muted)]">
                            +{t.xp} XP
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-5 border-t border-[var(--border-subtle)] pt-4">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="text-[var(--text-muted)]">
                      Прогресс модуля: {hydrated ? prog.done : 0}/{prog.total}
                    </span>
                    <span className="font-mono text-[var(--text-secondary)]">
                      {hydrated ? prog.percent : 0}%
                    </span>
                  </div>
                  <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${hydrated ? prog.percent : 0}%`,
                        backgroundColor: styles.barColor,
                      }}
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      href={`/modules/${mod.slug}`}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
                    >
                      Теория и разбор ({mod.theory.length} глав)
                    </Link>
                    {modTasks[0] && (
                      <Link
                        href={`/tasks/${(modTasks.find((t) => !completedTasks.has(t.id)) ?? modTasks[0]).id}`}
                        className="flex items-center gap-1 rounded-xl border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-primary)] transition-colors hover:brightness-105"
                      >
                        В редактор
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {/* Sandbox & Cheat Sheets Card */}
          <div className="flex flex-col justify-between rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-6">
            <div>
              <span className="rounded-md border border-[var(--accent-go-border)] bg-[var(--accent-go-soft)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--accent-go)]">
                Инструменты разработчика
              </span>
              <h3 className="mt-3 text-xl font-bold text-[var(--text-primary)]">
                Песочница Go 1.26 & Шпаргалка Архитектора
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                Экспериментируй с любым Go-кодом, включай{" "}
                <code className="font-mono text-[var(--accent-primary)]">-race</code> детектор, тестируй{" "}
                <code className="font-mono text-[var(--accent-go)]">pgxpool</code> и{" "}
                <code className="font-mono text-[var(--accent-plum)]">grpc/metadata</code> в свободной
                песочнице, или держи под рукой таблицы SQLSTATE → HTTP/gRPC.
              </p>
            </div>
            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Link
                href="/sandbox"
                className="flex items-center justify-between rounded-xl border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] p-4 text-sm font-semibold text-[var(--accent-primary)] transition-colors hover:brightness-105"
              >
                <span className="flex items-center gap-2">
                  <Terminal className="h-4 w-4" />
                  Открыть Песочницу
                </span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/cheatsheet"
                className="flex items-center justify-between rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] p-4 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
              >
                <span className="flex items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4 text-[var(--accent-success)]" />
                  Шпаргалки
                </span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
