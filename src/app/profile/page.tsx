"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookMarked,
  Check,
  CheckCircle2,
  Clock,
  Database,
  Download,
  Flame,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Trophy,
  XCircle,
} from "lucide-react";
import { useProgress } from "@/context/ProgressContext";
import { useTheme } from "@/context/ThemeContext";
import { COURSES, MODULES, TASKS, getModulesByCourse, getTaskById } from "@/data/course";
import type { CourseId } from "@/types/course";

const AVATAR_CHOICES = ["🐹", "🦊", "🦉", "⚡", "🛠️", "🐘", "🚀", "📚"];

export default function ProfilePage() {
  const {
    hydrated,
    dbPath,
    profile,
    completedTasks,
    recentActivity,
    dailyActivity,
    streakDays,
    notes,
    xp,
    totalXp,
    rank,
    updateProfile,
    addNote,
    deleteNote,
    resetCourseProgress,
    getCourseProgress,
    getModuleProgress,
  } = useProgress();
  const { theme } = useTheme();

  const [name, setName] = useState(profile.name);
  const [handle, setHandle] = useState(profile.handle);
  const [avatarEmoji, setAvatarEmoji] = useState(profile.avatarEmoji);
  const [goal, setGoal] = useState(profile.goal);
  const [dailyTarget, setDailyTarget] = useState(profile.dailyTarget);
  const [bio, setBio] = useState(profile.bio);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Study notes form
  const [noteTitle, setNoteTitle] = useState("");
  const [noteCourse, setNoteCourse] = useState<CourseId>("go-backend");
  const [noteContent, setNoteContent] = useState("");
  const [noteFilter, setNoteFilter] = useState<"all" | CourseId>("all");

  useEffect(() => {
    if (!hydrated) return;
    setName(profile.name);
    setHandle(profile.handle);
    setAvatarEmoji(profile.avatarEmoji);
    setGoal(profile.goal);
    setDailyTarget(profile.dailyTarget);
    setBio(profile.bio);
  }, [hydrated, profile]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({ name, handle, avatarEmoji, goal, dailyTarget, bio });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim()) return;
    await addNote(noteTitle, noteCourse, noteContent);
    setNoteTitle("");
    setNoteContent("");
  };

  const handleExportBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      profile,
      completedTasks: Array.from(completedTasks),
      xp,
      streakDays,
      notes,
      recentActivity,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `goforge-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const [todayKey, setTodayKey] = useState<string>("");

  useEffect(() => {
    setTodayKey(new Date().toISOString().slice(0, 10));
  }, []);

  // Build last 14 days activity strip (client-side date to avoid prerender mismatch)
  const last14Days = useMemo(() => {
    if (!todayKey) return [];
    const byDay = new Map(dailyActivity.map((d) => [d.day, d]));
    const baseMs = Date.parse(`${todayKey}T00:00:00Z`);
    const arr: { day: string; label: string; runs: number; solves: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const dt = new Date(baseMs - i * 86_400_000);
      const key = dt.toISOString().slice(0, 10);
      const rec = byDay.get(key);
      arr.push({
        day: key,
        label: key.slice(5),
        runs: rec?.runs ?? 0,
        solves: rec?.solves ?? 0,
      });
    }
    return arr;
  }, [dailyActivity, todayKey]);

  const todaySolves = todayKey ? (dailyActivity.find((d) => d.day === todayKey)?.solves ?? 0) : 0;

  const filteredNotes = useMemo(
    () => (noteFilter === "all" ? notes : notes.filter((n) => n.courseId === noteFilter)),
    [notes, noteFilter]
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 lg:px-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-3xl">
            {profile.avatarEmoji}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">{profile.name}</h1>
              <span className="font-mono text-xs text-[var(--text-muted)]">{profile.handle}</span>
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${rank.badgeColor}`}>
                {rank.title}
              </span>
            </div>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{profile.goal}</p>
            <div className="mt-1.5 flex items-center gap-3 text-xs text-[var(--text-muted)]">
              <span className="flex items-center gap-1">
                <Database className="h-3.5 w-3.5 text-[var(--accent-success)]" />
                Хранилище: <code className="font-mono text-[var(--text-secondary)]">{dbPath}</code>
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportBackup}
          className="flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
        >
          <Download className="h-3.5 w-3.5 text-[var(--accent-go)]" />
          Экспорт JSON бэкапа
        </button>
      </div>

      {/* KPI Cards */}
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Решено задач</span>
            <CheckCircle2 className="h-4 w-4 text-[var(--accent-success)]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-extrabold text-[var(--text-primary)]">
            {completedTasks.size}
            <span className="text-sm font-normal text-[var(--text-muted)]"> / {TASKS.length}</span>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Опыт (XP)</span>
            <Trophy className="h-4 w-4 text-[var(--accent-primary)]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-extrabold text-[var(--accent-primary)]">
            {xp}
            <span className="text-sm font-normal text-[var(--text-muted)]"> / {totalXp}</span>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Серия дней</span>
            <Flame className="h-4 w-4 text-[var(--accent-primary)]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-extrabold text-[var(--text-primary)]">
            {streakDays} <span className="text-sm font-normal text-[var(--text-muted)]">дн.</span>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Цель на сегодня</span>
            <Clock className="h-4 w-4 text-[var(--accent-go)]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-extrabold text-[var(--text-primary)]">
            {todaySolves}
            <span className="text-sm font-normal text-[var(--text-muted)]"> / {profile.dailyTarget}</span>
          </div>
        </div>
      </div>

      {/* Main 2-column grid */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Courses progress + Activity Heatmap + Recent Activity */}
        <div className="space-y-6 lg:col-span-7">
          {/* Progress across both courses */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="mb-4 text-base font-bold text-[var(--text-primary)]">
              Прогресс по курсам (в БД)
            </h2>
            <div className="space-y-5">
              {COURSES.map((course) => {
                const cp = getCourseProgress(course.id);
                const mods = getModulesByCourse(course.id);
                return (
                  <div
                    key={course.id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="rounded border border-[var(--accent-go-border)] bg-[var(--accent-go-soft)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-go)]">
                          {course.badge}
                        </span>
                        <h3 className="mt-1 text-sm font-bold text-[var(--text-primary)]">
                          {course.title}
                        </h3>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs text-[var(--text-secondary)]">
                          {cp.done}/{cp.total} ({cp.percent}%) · {cp.xp} XP
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`Сбросить прогресс курса «${course.title}»?`)) {
                              void resetCourseProgress(course.id);
                            }
                          }}
                          title="Сбросить прогресс курса"
                          className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--accent-danger)]"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                      <div
                        className="h-full rounded-full bg-[var(--accent-success)] transition-all duration-500"
                        style={{ width: `${cp.percent}%` }}
                      />
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {mods.map((m) => {
                        const mp = getModuleProgress(m.slug);
                        return (
                          <Link
                            key={m.slug}
                            href={`/modules/${m.slug}`}
                            className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs hover:border-[var(--accent-primary-border)]"
                          >
                            <span className="truncate text-[var(--text-secondary)]">
                              M{m.order}: {m.shortTitle}
                            </span>
                            <span className="ml-2 font-mono text-[11px] text-[var(--text-primary)]">
                              {mp.done}/{mp.total}
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 14-day activity */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="mb-3 text-base font-bold text-[var(--text-primary)]">
              Активность за 14 дней
            </h2>
            <div className="grid grid-cols-7 gap-2 sm:grid-cols-14">
              {last14Days.map((d) => {
                const intensity =
                  d.solves >= 3
                    ? "bg-[var(--accent-success)] text-[var(--bg-canvas)] border-[var(--accent-success)]"
                    : d.solves >= 1
                      ? "bg-[var(--accent-success-soft)] text-[var(--accent-success)] border-[var(--accent-success-border)]"
                      : d.runs >= 1
                        ? "bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] border-[var(--accent-primary-border)]"
                        : "bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-subtle)]";
                return (
                  <div
                    key={d.day}
                    title={`${d.day}: запусков ${d.runs}, решено ${d.solves}`}
                    className={`flex flex-col items-center justify-center rounded-lg border py-2 font-mono text-[10px] ${intensity}`}
                  >
                    <span className="font-bold">{d.solves > 0 ? d.solves : d.runs > 0 ? "·" : "0"}</span>
                    <span className="mt-0.5 text-[9px] opacity-75">{d.label.slice(3)}</span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Recent Activity Log */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="mb-3 text-base font-bold text-[var(--text-primary)]">
              История запусков и решений
            </h2>
            {recentActivity.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                Пока нет запусков. Реши любую задачу в редакторе — и история появится прямо из SQLite!
              </p>
            ) : (
              <div className="space-y-2">
                {recentActivity.slice(0, 12).map((item) => {
                  const task = getTaskById(item.taskId);
                  return (
                    <Link
                      key={item.id}
                      href={`/tasks/${item.taskId}`}
                      className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs hover:border-[var(--border-strong)]"
                    >
                      <div className="flex items-center gap-2 truncate">
                        {item.passed ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent-success)]" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 shrink-0 text-[var(--accent-danger)]" />
                        )}
                        <span className="truncate font-medium text-[var(--text-primary)]">
                          {task?.title ?? item.taskId}
                        </span>
                      </div>
                      <div className="ml-2 flex shrink-0 items-center gap-2 font-mono text-[11px] text-[var(--text-muted)]">
                        <span>{item.durationMs}ms</span>
                        <span>{item.createdAt.slice(5, 16)}</span>
                        <ArrowRight className="h-3 w-3" />
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right: Edit Local Profile + Personal Study Notes */}
        <div className="space-y-6 lg:col-span-5">
          {/* Edit Profile Form */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h2 className="mb-4 text-base font-bold text-[var(--text-primary)]">
              Настройки личного профиля
            </h2>
            <form onSubmit={handleSaveProfile} className="space-y-3.5">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  Аватар
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {AVATAR_CHOICES.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setAvatarEmoji(em)}
                      className={`flex h-9 w-9 items-center justify-center rounded-lg border text-lg transition-colors ${
                        avatarEmoji === em
                          ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-elevated)]"
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Имя
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Ник
                  </label>
                  <input
                    type="text"
                    value={handle}
                    onChange={(e) => setHandle(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Цель обучения
                </label>
                <input
                  type="text"
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Ежедневная цель (задач в день): <strong className="text-[var(--accent-primary)]">{dailyTarget}</strong>
                </label>
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={dailyTarget}
                  onChange={(e) => setDailyTarget(Number(e.target.value))}
                  className="w-full accent-[var(--accent-primary)]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  О себе / фокус
                </label>
                <textarea
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-[var(--accent-primary-hover)] disabled:opacity-60"
                style={{ color: theme === "light" ? "#fbf9f5" : "#181613" }}
              >
                {savedNotice ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
                {savedNotice ? "Сохранено в SQLite!" : saving ? "Сохранение..." : "Сохранить профиль"}
              </button>
            </form>
          </section>

          {/* Personal Study Notes saved in DB */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
                <BookMarked className="h-4 w-4 text-[var(--accent-primary)]" />
                Мои конспекты ({notes.length})
              </h2>
              <div className="flex gap-1 text-[11px]">
                {(
                  [
                    ["all", "Все"],
                    ["go-backend", "Go"],
                    ["sql-for-go", "SQL"],
                    ["nextjs-go", "Next"],
                  ] as const
                ).map(([v, label]) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setNoteFilter(v)}
                    className={`rounded px-2 py-0.5 ${
                      noteFilter === v
                        ? "bg-[var(--accent-primary-soft)] font-semibold text-[var(--accent-primary)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleAddNote} className="mb-4 space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Заголовок заметки..."
                  className="flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
                <select
                  value={noteCourse}
                  onChange={(e) => setNoteCourse(e.target.value as CourseId)}
                  className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                >
                  <option value="go-backend">Go Backend</option>
                  <option value="sql-for-go">SQL для Go</option>
                  <option value="nextjs-go">Next.js + Go</option>
                </select>
              </div>
              <textarea
                rows={2}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Запиши важный паттерн, команду или SQL-запрос..."
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
              <button
                type="submit"
                className="flex items-center gap-1 rounded-lg border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-primary)] hover:brightness-105"
              >
                <Plus className="h-3.5 w-3.5" />
                Добавить в конспект
              </button>
            </form>

            <div className="space-y-2.5">
              {filteredNotes.map((n) => (
                <div
                  key={n.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="rounded border border-[var(--accent-go-border)] bg-[var(--accent-go-soft)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--accent-go)]">
                        {n.courseId === "sql-for-go"
                          ? "SQL для Go"
                          : n.courseId === "nextjs-go"
                            ? "Next.js + Go"
                            : "Go Backend"}
                      </span>
                      <h3 className="mt-1 text-xs font-bold text-[var(--text-primary)]">{n.title}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => void deleteNote(n.id)}
                      className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--accent-danger)]"
                      title="Удалить заметку"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {n.content && (
                    <pre className="mt-2 whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      {n.content}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          </section>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4 text-xs text-[var(--text-muted)]">
            Всего модулей на платформе: <strong className="text-[var(--text-primary)]">{MODULES.length}</strong> · Задач:{" "}
            <strong className="text-[var(--text-primary)]">{TASKS.length}</strong>. Всё хранится локально в{" "}
            <code className="font-mono text-[var(--accent-go)]">{dbPath}</code>.
          </div>
        </div>
      </div>
    </div>
  );
}
