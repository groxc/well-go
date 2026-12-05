"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { TASKS, getTasksByCourse, getTotalCourseXP } from "@/data/course";
import type { CourseId } from "@/types/course";

export interface ProfileData {
  id: number;
  name: string;
  handle: string;
  avatarEmoji: string;
  goal: string;
  dailyTarget: number;
  bio: string;
  theme: "dark" | "light" | "crimson";
  lastTaskId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskMeta {
  taskId: string;
  status: "in_progress" | "completed";
  savedCode: string | null;
  attempts: number;
  bestDurationMs: number | null;
  completedAt: string | null;
  updatedAt: string;
}

export interface ActivityLogItem {
  id: number;
  taskId: string;
  eventType: "run" | "solve";
  passed: boolean;
  durationMs: number;
  createdAt: string;
}

export interface DailyActivityItem {
  day: string;
  runs: number;
  solves: number;
}

export interface StudyNoteItem {
  id: number;
  title: string;
  courseId: CourseId;
  content: string;
  updatedAt: string;
}

interface DBPayload {
  ok: boolean;
  profile: ProfileData;
  completedTasks: string[];
  savedCode: Record<string, string>;
  taskMeta: Record<string, TaskMeta>;
  unlockedHints: Record<string, number[]>;
  recentActivity: ActivityLogItem[];
  dailyActivity: DailyActivityItem[];
  streakDays: number;
  notes: StudyNoteItem[];
  dbPath: string;
}

interface ProgressContextValue {
  hydrated: boolean;
  dbConnected: boolean;
  dbPath: string;
  profile: ProfileData;
  completedTasks: Set<string>;
  taskMeta: Record<string, TaskMeta>;
  recentActivity: ActivityLogItem[];
  dailyActivity: DailyActivityItem[];
  streakDays: number;
  notes: StudyNoteItem[];
  xp: number;
  totalXp: number;
  rank: { title: string; nextXp: number; badgeColor: string };
  lastTaskId: string | null;
  markTaskCompleted: (taskId: string) => void;
  recordTaskRun: (taskId: string, passed: boolean, durationMs: number) => Promise<void>;
  getSavedCode: (taskId: string, fallback: string) => string;
  saveCode: (taskId: string, code: string) => void;
  resetTaskCode: (taskId: string) => void;
  getUnlockedHints: (taskId: string) => number[];
  unlockHint: (taskId: string, level: number) => void;
  setLastTask: (taskId: string) => void;
  updateProfile: (patch: Partial<Pick<ProfileData, "name" | "handle" | "avatarEmoji" | "goal" | "dailyTarget" | "bio">>) => Promise<void>;
  addNote: (title: string, courseId: CourseId, content: string) => Promise<void>;
  deleteNote: (id: number) => Promise<void>;
  resetCourseProgress: (courseId: CourseId) => Promise<void>;
  getModuleProgress: (moduleSlug: string) => { done: number; total: number; percent: number };
  getCourseProgress: (courseId: CourseId) => { done: number; total: number; percent: number; xp: number; totalXp: number };
}

const LEGACY_STORAGE_KEY = "goforge_progress_v1";
const MIGRATED_FLAG = "goforge_db_migrated_v1";

const DEFAULT_PROFILE: ProfileData = {
  id: 1,
  name: "Go Разработчик",
  handle: "@gopher",
  avatarEmoji: "🐹",
  goal: "Senior Go + PostgreSQL Backend",
  dailyTarget: 3,
  bio: "Локальный профиль обучения Go Backend и SQL для Go.",
  theme: "dark",
  lastTaskId: null,
  createdAt: "",
  updatedAt: "",
};

const ProgressContext = createContext<ProgressContextValue | null>(null);

function computeRank(xp: number): { title: string; nextXp: number; badgeColor: string } {
  if (xp >= 5200) {
    return {
      title: "Principal Go & SQL Architect",
      nextXp: 7500,
      badgeColor: "text-[var(--accent-plum)] border-[var(--accent-plum-border)] bg-[var(--accent-plum-soft)]",
    };
  }
  if (xp >= 3400) {
    return {
      title: "Staff Go Architect",
      nextXp: 5200,
      badgeColor: "text-[var(--accent-plum)] border-[var(--accent-plum-border)] bg-[var(--accent-plum-soft)]",
    };
  }
  if (xp >= 1800) {
    return {
      title: "Senior Go Backend",
      nextXp: 3400,
      badgeColor: "text-[var(--accent-success)] border-[var(--accent-success-border)] bg-[var(--accent-success-soft)]",
    };
  }
  if (xp >= 700) {
    return {
      title: "Middle+ Go Engineer",
      nextXp: 1800,
      badgeColor: "text-[var(--accent-primary)] border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)]",
    };
  }
  return {
    title: "Go Backend Practicer",
    nextXp: 700,
    badgeColor: "text-[var(--accent-go)] border-[var(--accent-go-border)] bg-[var(--accent-go-soft)]",
  };
}

export function ProgressProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [dbConnected, setDbConnected] = useState(false);
  const [dbPath, setDbPath] = useState("data/goforge.db");
  const [profile, setProfile] = useState<ProfileData>(DEFAULT_PROFILE);
  const [completedArr, setCompletedArr] = useState<string[]>([]);
  const [savedCodeMap, setSavedCodeMap] = useState<Record<string, string>>({});
  const [taskMeta, setTaskMeta] = useState<Record<string, TaskMeta>>({});
  const [unlockedHints, setUnlockedHints] = useState<Record<string, number[]>>({});
  const [recentActivity, setRecentActivity] = useState<ActivityLogItem[]>([]);
  const [dailyActivity, setDailyActivity] = useState<DailyActivityItem[]>([]);
  const [streakDays, setStreakDays] = useState(0);
  const [notes, setNotes] = useState<StudyNoteItem[]>([]);

  const saveTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const applyPayload = useCallback((data: DBPayload) => {
    if (!data.ok) return;
    setDbConnected(true);
    setDbPath(data.dbPath || "data/goforge.db");
    setProfile(data.profile);
    setCompletedArr(data.completedTasks ?? []);
    setSavedCodeMap(data.savedCode ?? {});
    setTaskMeta(data.taskMeta ?? {});
    setUnlockedHints(data.unlockedHints ?? {});
    setRecentActivity(data.recentActivity ?? []);
    setDailyActivity(data.dailyActivity ?? []);
    setStreakDays(data.streakDays ?? 0);
    setNotes(data.notes ?? []);
  }, []);

  useEffect(() => {
    let active = true;
    async function boot() {
      try {
        // One-time seamless migration from old localStorage if present
        const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
        const alreadyMigrated = localStorage.getItem(MIGRATED_FLAG);
        if (legacyRaw && !alreadyMigrated) {
          try {
            const parsed = JSON.parse(legacyRaw) as {
              completedTasks?: string[];
              savedCode?: Record<string, string>;
              unlockedHints?: Record<string, number[]>;
            };
            const migRes = await fetch("/api/progress", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "migrate_local",
                completedTasks: parsed.completedTasks ?? [],
                savedCode: parsed.savedCode ?? {},
                unlockedHints: parsed.unlockedHints ?? {},
              }),
            });
            const migData = (await migRes.json()) as DBPayload;
            if (active && migData.ok) {
              localStorage.setItem(MIGRATED_FLAG, "1");
              applyPayload(migData);
              setHydrated(true);
              return;
            }
          } catch {
            // fallback to plain GET
          }
        }

        const res = await fetch("/api/profile", { cache: "no-store" });
        const data = (await res.json()) as DBPayload;
        if (active && data.ok) {
          applyPayload(data);
        }
      } catch {
        // offline fallback
      } finally {
        if (active) setHydrated(true);
      }
    }
    void boot();
    return () => {
      active = false;
    };
  }, [applyPayload]);

  const completedSet = useMemo(() => new Set(completedArr), [completedArr]);

  const xp = useMemo(
    () => TASKS.reduce((acc, task) => (completedSet.has(task.id) ? acc + task.xp : acc), 0),
    [completedSet]
  );
  const totalXp = useMemo(() => getTotalCourseXP(), []);
  const rank = useMemo(() => computeRank(xp), [xp]);

  const markTaskCompleted = useCallback(
    (taskId: string) => {
      setCompletedArr((prev) => (prev.includes(taskId) ? prev : [...prev, taskId]));
      void fetch("/api/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "complete_task", taskId }),
      })
        .then((r) => r.json())
        .then((d: DBPayload) => applyPayload(d))
        .catch(() => {});
    },
    [applyPayload]
  );

  const recordTaskRun = useCallback(
    async (taskId: string, passed: boolean, durationMs: number) => {
      if (passed) {
        setCompletedArr((prev) => (prev.includes(taskId) ? prev : [...prev, taskId]));
      }
      try {
        const res = await fetch("/api/progress", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "record_run", taskId, passed, durationMs }),
        });
        const data = (await res.json()) as DBPayload;
        applyPayload(data);
      } catch {
        // ignore network hiccup
      }
    },
    [applyPayload]
  );

  const getSavedCode = useCallback(
    (taskId: string, fallback: string) => savedCodeMap[taskId] ?? fallback,
    [savedCodeMap]
  );

  const saveCode = useCallback((taskId: string, code: string) => {
    setSavedCodeMap((prev) => ({ ...prev, [taskId]: code }));
    if (saveTimersRef.current[taskId]) {
      clearTimeout(saveTimersRef.current[taskId]);
    }
    saveTimersRef.current[taskId] = setTimeout(() => {
      void fetch("/api/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save_code", taskId, code }),
      }).catch(() => {});
    }, 550);
  }, []);

  const resetTaskCode = useCallback((taskId: string) => {
    setSavedCodeMap((prev) => {
      const next = { ...prev };
      delete next[taskId];
      return next;
    });
    void fetch("/api/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset_code", taskId }),
    }).catch(() => {});
  }, []);

  const getUnlockedHints = useCallback(
    (taskId: string) => unlockedHints[taskId] ?? [],
    [unlockedHints]
  );

  const unlockHint = useCallback((taskId: string, level: number) => {
    setUnlockedHints((prev) => {
      const cur = prev[taskId] ?? [];
      if (cur.includes(level)) return prev;
      return { ...prev, [taskId]: [...cur, level] };
    });
    void fetch("/api/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "unlock_hint", taskId, hintLevel: level }),
    }).catch(() => {});
  }, []);

  const setLastTask = useCallback((taskId: string) => {
    setProfile((prev) => (prev.lastTaskId === taskId ? prev : { ...prev, lastTaskId: taskId }));
    void fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lastTaskId: taskId }),
    }).catch(() => {});
  }, []);

  const updateProfile = useCallback(
    async (
      patch: Partial<Pick<ProfileData, "name" | "handle" | "avatarEmoji" | "goal" | "dailyTarget" | "bio">>
    ) => {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = (await res.json()) as DBPayload;
      applyPayload(data);
    },
    [applyPayload]
  );

  const addNote = useCallback(
    async (title: string, courseId: CourseId, content: string) => {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, courseId, content }),
      });
      const data = (await res.json()) as DBPayload;
      applyPayload(data);
    },
    [applyPayload]
  );

  const deleteNote = useCallback(
    async (id: number) => {
      const res = await fetch(`/api/notes?id=${id}`, { method: "DELETE" });
      const data = (await res.json()) as DBPayload;
      applyPayload(data);
    },
    [applyPayload]
  );

  const resetCourseProgress = useCallback(
    async (courseId: CourseId) => {
      const taskIds = getTasksByCourse(courseId).map((t) => t.id);
      const res = await fetch("/api/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_course", taskIds }),
      });
      const data = (await res.json()) as DBPayload;
      applyPayload(data);
    },
    [applyPayload]
  );

  const getModuleProgress = useCallback(
    (moduleSlug: string) => {
      const modTasks = TASKS.filter((t) => t.moduleSlug === moduleSlug);
      const done = modTasks.filter((t) => completedSet.has(t.id)).length;
      const total = modTasks.length;
      return {
        done,
        total,
        percent: total === 0 ? 0 : Math.round((done / total) * 100),
      };
    },
    [completedSet]
  );

  const getCourseProgress = useCallback(
    (courseId: CourseId) => {
      const list = getTasksByCourse(courseId);
      const doneList = list.filter((t) => completedSet.has(t.id));
      const done = doneList.length;
      const total = list.length;
      return {
        done,
        total,
        percent: total === 0 ? 0 : Math.round((done / total) * 100),
        xp: doneList.reduce((s, t) => s + t.xp, 0),
        totalXp: list.reduce((s, t) => s + t.xp, 0),
      };
    },
    [completedSet]
  );

  const value: ProgressContextValue = {
    hydrated,
    dbConnected,
    dbPath,
    profile,
    completedTasks: completedSet,
    taskMeta,
    recentActivity,
    dailyActivity,
    streakDays,
    notes,
    xp,
    totalXp,
    rank,
    lastTaskId: profile.lastTaskId,
    markTaskCompleted,
    recordTaskRun,
    getSavedCode,
    saveCode,
    resetTaskCode,
    getUnlockedHints,
    unlockHint,
    setLastTask,
    updateProfile,
    addNote,
    deleteNote,
    resetCourseProgress,
    getModuleProgress,
    getCourseProgress,
  };

  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
}

export function useProgress() {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error("useProgress must be used inside ProgressProvider");
  return ctx;
}
