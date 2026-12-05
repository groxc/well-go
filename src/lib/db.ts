import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const DATA_DIR = path.resolve(process.cwd(), "data");
const DB_PATH = path.join(/*turbopackIgnore: true*/ DATA_DIR, "goforge.db");

let dbInstance: DatabaseSync | null = null;

export interface UserProfile {
  id: number;
  name: string;
  handle: string;
  avatarEmoji: string;
  goal: string;
  dailyTarget: number;
  bio: string;
  theme: "dark" | "light" | "crimson";
  createdAt: string;
  updatedAt: string;
}

export interface TaskProgressRow {
  taskId: string;
  status: "in_progress" | "completed";
  savedCode: string | null;
  attempts: number;
  bestDurationMs: number | null;
  completedAt: string | null;
  updatedAt: string;
}

export interface ActivityEntry {
  id: number;
  taskId: string;
  eventType: "run" | "solve";
  passed: boolean;
  durationMs: number;
  createdAt: string;
}

export interface StudyNote {
  id: number;
  title: string;
  courseId: "go-backend" | "sql-for-go" | "nextjs-go";
  content: string;
  updatedAt: string;
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");

  db.exec(`
    CREATE TABLE IF NOT EXISTS profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL DEFAULT 'Go Разработчик',
      handle TEXT NOT NULL DEFAULT '@gopher',
      avatar_emoji TEXT NOT NULL DEFAULT '🐹',
      goal TEXT NOT NULL DEFAULT 'Senior Go + PostgreSQL Backend',
      daily_target INTEGER NOT NULL DEFAULT 3,
      bio TEXT NOT NULL DEFAULT 'Прохожу плотный локальный трек Go Backend и SQL для Go.',
      theme TEXT NOT NULL DEFAULT 'dark',
      last_task_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS task_progress (
      profile_id INTEGER NOT NULL,
      task_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'in_progress',
      saved_code TEXT,
      attempts INTEGER NOT NULL DEFAULT 0,
      best_duration_ms INTEGER,
      completed_at TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (profile_id, task_id),
      FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS unlocked_hints (
      profile_id INTEGER NOT NULL,
      task_id TEXT NOT NULL,
      hint_level INTEGER NOT NULL,
      unlocked_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (profile_id, task_id, hint_level),
      FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS activity_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      profile_id INTEGER NOT NULL,
      task_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      passed INTEGER NOT NULL DEFAULT 0,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS study_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      profile_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      course_id TEXT NOT NULL DEFAULT 'go-backend',
      content TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
    );
  `);

  // Ensure default local profile #1 exists
  const existing = db.prepare("SELECT id FROM profiles WHERE id = 1").get();
  if (!existing) {
    db.prepare(
      `INSERT INTO profiles (id, name, handle, avatar_emoji, goal, daily_target, bio, theme)
       VALUES (1, 'Go Разработчик', '@gopher', '🐹', 'Senior Go + PostgreSQL Backend', 3, 'Личный локальный профиль обучения Golang, PostgreSQL, HTTP, Protobuf и gRPC.', 'dark')`
    ).run();

    db.prepare(
      `INSERT INTO study_notes (profile_id, title, course_id, content)
       VALUES
       (1, 'Главные правила pgx/v5 и транзакций', 'go-backend', '- Всегда defer tx.Rollback(ctx) сразу после BeginTx\n- За PgBouncer в Transaction mode ставим QueryExecModeSimpleProtocol или CacheDescribe\n- Сортируем ID перед FOR UPDATE, чтобы исключить deadlock (40P01)'),
       (1, 'Шпаргалка по индексам и LEFT JOIN', 'sql-for-go', '- Условие по правой таблице в LEFT JOIN пишем в ON, а не в WHERE\n- В составном индексе сначала колонки с = (Equality), потом диапазон/сортировка\n- Вместо OFFSET используем keyset-пагинацию по (created_at, id)')`
    ).run();
  }

  dbInstance = db;
  return db;
}

export function getProfileState(profileId = 1) {
  const db = getDb();

  const row = db
    .prepare(
      `SELECT id, name, handle, avatar_emoji, goal, daily_target, bio, theme, last_task_id, created_at, updated_at
       FROM profiles WHERE id = ?`
    )
    .get(profileId) as Record<string, unknown> | undefined;

  if (!row) {
    throw new Error("Profile not found");
  }

  const profile: UserProfile & { lastTaskId: string | null } = {
    id: Number(row.id),
    name: String(row.name),
    handle: String(row.handle),
    avatarEmoji: String(row.avatar_emoji),
    goal: String(row.goal),
    dailyTarget: Number(row.daily_target),
    bio: String(row.bio),
    theme: row.theme === "light" ? "light" : row.theme === "crimson" ? "crimson" : "dark",
    lastTaskId: row.last_task_id ? String(row.last_task_id) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };

  const progressRows = db
    .prepare(
      `SELECT task_id, status, saved_code, attempts, best_duration_ms, completed_at, updated_at
       FROM task_progress WHERE profile_id = ?`
    )
    .all(profileId) as Record<string, unknown>[];

  const completedTasks: string[] = [];
  const savedCode: Record<string, string> = {};
  const taskMeta: Record<string, TaskProgressRow> = {};

  for (const r of progressRows) {
    const taskId = String(r.task_id);
    const status = r.status === "completed" ? "completed" : "in_progress";
    if (status === "completed") completedTasks.push(taskId);
    if (typeof r.saved_code === "string") savedCode[taskId] = r.saved_code;
    taskMeta[taskId] = {
      taskId,
      status,
      savedCode: typeof r.saved_code === "string" ? r.saved_code : null,
      attempts: Number(r.attempts ?? 0),
      bestDurationMs: r.best_duration_ms !== null ? Number(r.best_duration_ms) : null,
      completedAt: r.completed_at ? String(r.completed_at) : null,
      updatedAt: String(r.updated_at),
    };
  }

  const hintRows = db
    .prepare(
      `SELECT task_id, hint_level FROM unlocked_hints WHERE profile_id = ? ORDER BY hint_level ASC`
    )
    .all(profileId) as Record<string, unknown>[];

  const unlockedHints: Record<string, number[]> = {};
  for (const h of hintRows) {
    const tid = String(h.task_id);
    if (!unlockedHints[tid]) unlockedHints[tid] = [];
    unlockedHints[tid].push(Number(h.hint_level));
  }

  const recentActivity = (
    db
      .prepare(
        `SELECT id, task_id, event_type, passed, duration_ms, created_at
         FROM activity_log WHERE profile_id = ?
         ORDER BY id DESC LIMIT 30`
      )
      .all(profileId) as Record<string, unknown>[]
  ).map<ActivityEntry>((a) => ({
    id: Number(a.id),
    taskId: String(a.task_id),
    eventType: a.event_type === "solve" ? "solve" : "run",
    passed: Number(a.passed) === 1,
    durationMs: Number(a.duration_ms),
    createdAt: String(a.created_at),
  }));

  // Daily activity counts for last 14 days + streak calculation
  const dailyRows = db
    .prepare(
      `SELECT substr(created_at, 1, 10) AS day,
              COUNT(*) AS runs,
              SUM(CASE WHEN event_type = 'solve' THEN 1 ELSE 0 END) AS solves
       FROM activity_log
       WHERE profile_id = ?
       GROUP BY day
       ORDER BY day DESC
       LIMIT 60`
    )
    .all(profileId) as Record<string, unknown>[];

  const dailyActivity = dailyRows.map((d) => ({
    day: String(d.day),
    runs: Number(d.runs),
    solves: Number(d.solves),
  }));

  // Compute streak (consecutive days with at least 1 run or solve ending today or yesterday)
  const activeDaySet = new Set(dailyActivity.map((d) => d.day));
  let streakDays = 0;
  const cursor = new Date();
  const fmt = (dt: Date) => dt.toISOString().slice(0, 10);
  if (!activeDaySet.has(fmt(cursor))) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  while (activeDaySet.has(fmt(cursor))) {
    streakDays++;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  const notes = (
    db
      .prepare(
        `SELECT id, title, course_id, content, updated_at
         FROM study_notes WHERE profile_id = ?
         ORDER BY updated_at DESC, id DESC`
      )
      .all(profileId) as Record<string, unknown>[]
  ).map<StudyNote>((n) => ({
    id: Number(n.id),
    title: String(n.title),
    courseId:
      n.course_id === "sql-for-go"
        ? "sql-for-go"
        : n.course_id === "nextjs-go"
          ? "nextjs-go"
          : "go-backend",
    content: String(n.content),
    updatedAt: String(n.updated_at),
  }));

  return {
    profile,
    completedTasks,
    savedCode,
    taskMeta,
    unlockedHints,
    recentActivity,
    dailyActivity,
    streakDays,
    notes,
    dbPath: "data/goforge.db",
  };
}
