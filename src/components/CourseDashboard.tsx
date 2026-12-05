"use client";

import React, { useState } from "react";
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
  Table2,
  Terminal,
  User,
  Zap,
} from "lucide-react";
import { useProgress } from "@/context/ProgressContext";
import { useTheme } from "@/context/ThemeContext";
import {
  COURSES,
  DIFFICULTY_DISPLAY,
  TASKS,
  getModulesByCourse,
  getTaskById,
  getTasksByCourse,
  getTasksByModule,
} from "@/data/course";
import type { CourseId, CourseModule } from "@/types/course";

const MODULE_ICONS: Record<CourseModule["icon"], React.ComponentType<{ className?: string }>> = {
  cpu: Cpu,
  database: Database,
  globe: Globe,
  "file-code": FileCode2,
  zap: Zap,
  table: Table2,
  layers: Layers,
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
  crimson: {
    iconCls: "bg-[var(--accent-crimson-soft)] text-[var(--accent-crimson)] border-[var(--accent-crimson-border)]",
    badgeCls: "bg-[var(--accent-crimson-soft)] text-[var(--accent-crimson)] border-[var(--accent-crimson-border)]",
    barColor: "var(--accent-crimson)",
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

const SQL_TRACK_STEPS = [
  {
    level: "Этап 1",
    title: "DDL Констрейнты & JOIN",
    desc: "CHECK / UNIQUE / FK, ловушка LEFT JOIN в WHERE, COALESCE и NOT EXISTS вместо NOT IN",
    taskId: "s1-left-join-ltv",
  },
  {
    level: "Этап 2",
    title: "CTE & Оконные функции",
    desc: "ROW_NUMBER, DENSE_RANK, SUM() OVER (Running Balance) и LAG() для детектора аномалий",
    taskId: "s2-latest-order-status",
  },
  {
    level: "Этап 3",
    title: "UPSERT, RETURNING & Keyset",
    desc: "ON CONFLICT DO UPDATE, атомарное списание stock >= qty и пагинация без OFFSET",
    taskId: "s3-upsert-daily-stats",
  },
  {
    level: "Этап 4",
    title: "Индексы B-Tree & EXPLAIN",
    desc: "Составные индексы Equality → Sort, Partial Indexes и SARGable-оптимизация запросов",
    taskId: "s4-composite-index",
  },
];

const NEXT_TRACK_STEPS = [
  {
    level: "Этап 1",
    title: "App Router, RSC & Cache",
    desc: "Donut Pattern, async params/searchParams, Route Handlers и точечный revalidateTag",
    taskId: "n1-st-search-params",
  },
  {
    level: "Этап 2",
    title: "Zod v4 + FormData + oneof",
    desc: "safeParse, z.coerce для env и форм, discriminatedUnion (пара к Proto oneof) и refine",
    taskId: "n2-st-zod-register",
  },
  {
    level: "Этап 3",
    title: "Next.js BFF → Go HTTP",
    desc: "httpOnly Cookie → Bearer JWT, AbortSignal.timeout, Zod-валидация ответа и allSettled",
    taskId: "n3-jrp-typed-go-client",
  },
  {
    level: "Этап 4",
    title: "Next.js + gRPC / Connect / Proto",
    desc: "Monorepo buf (Go + TS), google.api.http, маппинг 16 gRPC кодов и BigInt/int64",
    taskId: "n4-md-grpc-to-http-mapper",
  },
];

export function CourseDashboard() {
  const [activeCourse, setActiveCourse] = useState<CourseId>("go-backend");
  const {
    completedTasks,
    xp,
    totalXp,
    rank,
    profile,
    streakDays,
    lastTaskId,
    getModuleProgress,
    getCourseProgress,
    hydrated,
  } = useProgress();
  const { theme, setTheme } = useTheme();

  const totalDone = completedTasks.size;
  const overallPercent = Math.round((totalDone / TASKS.length) * 100);
  const resumeTask =
    (lastTaskId ? getTaskById(lastTaskId) : null) ??
    TASKS.find((t) => !completedTasks.has(t.id)) ??
    TASKS[0];

  const activeModules = getModulesByCourse(activeCourse);
  const activeCourseTasks = getTasksByCourse(activeCourse);
  const roadmap =
    activeCourse === "go-backend"
      ? PG_LEVELS
      : activeCourse === "sql-for-go"
        ? SQL_TRACK_STEPS
        : NEXT_TRACK_STEPS;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 lg:px-6">
      {/* Calm Editorial Hero */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 lg:p-10">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-8">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)]">
              <BookOpen className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              Личная локальная академия · 3 курса · {TASKS.length} заданий · прогресс в SQLite
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-4xl lg:text-[42px] lg:leading-[1.15]">
              Full-Stack тренажёр{" "}
              <span className="text-[var(--accent-primary)]">Go · SQL · Next.js</span>
            </h1>
            <p className="mt-3.5 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
              Три плотных курса с лестницей <strong className="text-[var(--text-primary)]">Студент → Staff</strong>:
              {" "}Go Backend (<code className="font-mono text-xs text-[var(--accent-go)]">map/for/if</code>, PG L1–L4, HTTP, gRPC),
              {" "}живой <strong className="text-[var(--text-primary)]">SQL для Go</strong> (JOIN, Оконные функции, EXPLAIN) и{" "}
              <strong className="text-[var(--accent-crimson)]">Next.js + Zod + gRPC/Proto</strong> (App Router, BFF, Connect-RPC).
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href={`/tasks/${resumeTask.id}`}
                className="flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-3 text-sm font-semibold transition-colors hover:bg-[var(--accent-primary-hover)]"
                style={{ color: theme === "light" ? "#fbf9f5" : "#181613" }}
              >
                <Play className="h-4 w-4 fill-current" />
                {totalDone > 0 ? "Продолжить: " + resumeTask.title.slice(0, 30) : "Начать первую задачу"}
              </Link>
              <button
                type="button"
                onClick={() => {
                  setActiveCourse("nextjs-go");
                  if (theme !== "crimson") setTheme("crimson");
                }}
                className="flex items-center gap-2 rounded-xl border border-[var(--accent-crimson-border)] bg-[var(--accent-crimson-soft)] px-4 py-3 text-sm font-semibold text-[var(--accent-crimson)] transition-colors hover:brightness-105"
              >
                <Layers className="h-4 w-4" />
                Курс Next.js + Go (тема Бордо)
              </button>
              <Link
                href="/profile"
                className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-transparent px-4 py-3 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              >
                <User className="h-4 w-4 text-[var(--accent-primary)]" />
                Профиль ({profile.avatarEmoji} {profile.name})
              </Link>
            </div>
          </div>

          {/* Progress Summary Card */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-5 lg:col-span-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                Прогресс в SQLite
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
                <div className="font-mono text-sm font-bold text-[var(--text-primary)]">3</div>
                <div className="text-[11px] text-[var(--text-muted)]">Курса</div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
                <div className="font-mono text-sm font-bold text-[var(--accent-success)]">{TASKS.length}</div>
                <div className="text-[11px] text-[var(--text-muted)]">Заданий</div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
                <div className="font-mono text-sm font-bold text-[var(--accent-primary)]">
                  {hydrated ? streakDays : 0}д
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">Серия</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3-Course Selector Cards */}
      <section className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
        {COURSES.map((course) => {
          const isSelected = course.id === activeCourse;
          const cp = getCourseProgress(course.id);
          const modsCount = getModulesByCourse(course.id).length;
          return (
            <button
              key={course.id}
              type="button"
              onClick={() => setActiveCourse(course.id)}
              className={`rounded-2xl border p-5 text-left transition-all ${
                isSelected
                  ? course.id === "nextjs-go"
                    ? "border-[var(--accent-crimson)] bg-[var(--bg-surface)] ring-1 ring-[var(--accent-crimson-border)]"
                    : "border-[var(--accent-primary)] bg-[var(--bg-surface)] ring-1 ring-[var(--accent-primary-border)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface)]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`rounded-md border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                    course.id === "go-backend"
                      ? "border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                      : course.id === "sql-for-go"
                        ? "border-[var(--accent-go-border)] bg-[var(--accent-go-soft)] text-[var(--accent-go)]"
                        : "border-[var(--accent-crimson-border)] bg-[var(--accent-crimson-soft)] text-[var(--accent-crimson)]"
                  }`}
                >
                  {course.badge}
                </span>
                <span className="font-mono text-xs text-[var(--text-secondary)]">
                  {hydrated ? cp.done : 0}/{cp.total} · {hydrated ? cp.percent : 0}%
                </span>
              </div>
              <h2 className="mt-2.5 text-base font-bold text-[var(--text-primary)]">{course.title}</h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">{course.subtitle}</p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${hydrated ? cp.percent : 0}%`,
                    backgroundColor:
                      course.id === "go-backend"
                        ? "var(--accent-primary)"
                        : course.id === "sql-for-go"
                          ? "var(--accent-go)"
                          : "var(--accent-crimson)",
                  }}
                />
              </div>
              <div className="mt-2.5 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                <span>
                  {modsCount} модулей · {cp.totalXp} XP
                </span>
                <span
                  className={
                    isSelected
                      ? course.id === "nextjs-go"
                        ? "font-semibold text-[var(--accent-crimson)]"
                        : "font-semibold text-[var(--accent-primary)]"
                      : ""
                  }
                >
                  {isSelected ? "Открыт ниже ↓" : "Выбрать"}
                </span>
              </div>
            </button>
          );
        })}
      </section>

      {/* Track Roadmap Strip */}
      <section className="mt-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-[var(--accent-primary)] uppercase">
              {activeCourse === "go-backend" ? (
                <Database className="h-4 w-4" />
              ) : activeCourse === "sql-for-go" ? (
                <Table2 className="h-4 w-4" />
              ) : (
                <Layers className="h-4 w-4 text-[var(--accent-crimson)]" />
              )}
              {activeCourse === "go-backend"
                ? "Главный трек Go Backend"
                : activeCourse === "sql-for-go"
                  ? "Маршрут курса SQL для Go"
                  : "Маршрут Next.js + Go (Zod, BFF, gRPC)"}
            </div>
            <h2 className="mt-1 text-xl font-bold text-[var(--text-primary)]">
              {activeCourse === "go-backend"
                ? "Эволюция подключения к PostgreSQL: Level 1 → Level 4"
                : activeCourse === "sql-for-go"
                  ? "От правильных схем и JOIN до Оконных функций и EXPLAIN"
                  : "От App Router и Zod к BFF и gRPC / Connect-RPC с Go"}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            {activeCourse === "nextjs-go" && theme !== "crimson" && (
              <button
                type="button"
                onClick={() => setTheme("crimson")}
                className="rounded-lg border border-[var(--accent-crimson-border)] bg-[var(--accent-crimson-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-crimson)] hover:brightness-105"
              >
                Включить тему «Бордо»
              </button>
            )}
            <Link
              href={
                activeCourse === "go-backend"
                  ? "/modules/postgres-levels"
                  : activeCourse === "sql-for-go"
                    ? "/modules/sql-joins-modeling"
                    : "/modules/next-app-router-core"
              }
              className="flex items-center gap-1 text-xs font-semibold text-[var(--accent-primary)] hover:underline"
            >
              Открыть теорию
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {roadmap.map((item) => {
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
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {item.desc}
                  </p>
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

      {/* Active Course Modules Grid */}
      <section className="mt-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-2xl font-bold text-[var(--text-primary)]">
              <Layers className="h-5 w-5 text-[var(--accent-primary)]" />
              {activeCourse === "go-backend"
                ? `Модули курса Go Backend (${activeModules.length})`
                : activeCourse === "sql-for-go"
                  ? `Модули курса SQL для Go (${activeModules.length})`
                  : `Модули курса Next.js + Go (${activeModules.length})`}
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {activeCourse === "go-backend"
                ? `Теория с антипаттернами «До / После» и ${activeCourseTasks.length} задач с реальным компилятором Go.`
                : activeCourse === "sql-for-go"
                  ? `Живое выполнение SQL-запросов, таблица результатов и ${activeCourseTasks.length} задач с проверкой EXPLAIN и DDL.`
                  : `Все фишки App Router, Zod v4, BFF и gRPC/Connect-RPC — ${activeCourseTasks.length} задач на реальном bun test + Proto/buf.`}
            </p>
          </div>
          <Link
            href="/tasks"
            className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]"
          >
            <Code2 className="h-4 w-4 text-[var(--accent-go)]" />
            Все {TASKS.length} заданий
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {activeModules.map((mod) => {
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
                          <div className="ml-2 flex shrink-0 items-center gap-1.5">
                            <span className={`rounded border px-1.5 py-0.2 text-[10px] font-medium ${DIFFICULTY_DISPLAY[t.difficulty].cls}`}>
                              {DIFFICULTY_DISPLAY[t.difficulty].label}
                            </span>
                            <span className="font-mono text-[11px] text-[var(--text-muted)]">
                              +{t.xp}
                            </span>
                          </div>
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

          {/* Tools Card */}
          <div className="flex flex-col justify-between rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-6">
            <div>
              <span className="rounded-md border border-[var(--accent-go-border)] bg-[var(--accent-go-soft)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--accent-go)]">
                Инструменты разработчика
              </span>
              <h3 className="mt-3 text-xl font-bold text-[var(--text-primary)]">
                Песочница Go & SQL + Личный Профиль
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                Запускай свободный код Go 1.26 (с <code className="font-mono">-race</code>) и живые SQL-запросы
                в песочнице, веди личные конспекты и отслеживай серию дней в профиле.
              </p>
            </div>
            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Link
                href="/sandbox"
                className="flex items-center justify-between rounded-xl border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] p-3.5 text-xs font-semibold text-[var(--accent-primary)] transition-colors hover:brightness-105"
              >
                <span className="flex items-center gap-1.5">
                  <Terminal className="h-4 w-4" />
                  Песочница
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/cheatsheet"
                className="flex items-center justify-between rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] p-3.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
              >
                <span className="flex items-center gap-1.5">
                  <FileSpreadsheet className="h-4 w-4 text-[var(--accent-success)]" />
                  Шпаргалки
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/profile"
                className="flex items-center justify-between rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] p-3.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
              >
                <span className="flex items-center gap-1.5">
                  <User className="h-4 w-4 text-[var(--accent-go)]" />
                  Профиль
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
