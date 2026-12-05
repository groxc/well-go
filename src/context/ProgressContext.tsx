"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { TASKS, getTotalCourseXP } from "@/data/course";

interface ProgressState {
  completedTasks: string[];
  savedCode: Record<string, string>;
  unlockedHints: Record<string, number[]>;
  lastTaskId: string | null;
}

interface ProgressContextValue {
  hydrated: boolean;
  completedTasks: Set<string>;
  xp: number;
  totalXp: number;
  rank: { title: string; nextXp: number; badgeColor: string };
  lastTaskId: string | null;
  markTaskCompleted: (taskId: string) => void;
  getSavedCode: (taskId: string, fallback: string) => string;
  saveCode: (taskId: string, code: string) => void;
  resetTaskCode: (taskId: string) => void;
  getUnlockedHints: (taskId: string) => number[];
  unlockHint: (taskId: string, level: number) => void;
  setLastTask: (taskId: string) => void;
  getModuleProgress: (moduleSlug: string) => { done: number; total: number; percent: number };
}

const STORAGE_KEY = "goforge_progress_v1";

const DEFAULT_STATE: ProgressState = {
  completedTasks: [],
  savedCode: {},
  unlockedHints: {},
  lastTaskId: null,
};

const ProgressContext = createContext<ProgressContextValue | null>(null);

function computeRank(xp: number): { title: string; nextXp: number; badgeColor: string } {
  if (xp >= 3800) {
    return {
      title: "Staff Go Architect",
      nextXp: 5000,
      badgeColor: "text-[var(--accent-plum)] border-[var(--accent-plum-border)] bg-[var(--accent-plum-soft)]",
    };
  }
  if (xp >= 2400) {
    return {
      title: "Senior Go Backend",
      nextXp: 3800,
      badgeColor: "text-[var(--accent-success)] border-[var(--accent-success-border)] bg-[var(--accent-success-soft)]",
    };
  }
  if (xp >= 1000) {
    return {
      title: "Middle+ Go Engineer",
      nextXp: 2400,
      badgeColor: "text-[var(--accent-primary)] border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)]",
    };
  }
  return {
    title: "Go Backend Practicer",
    nextXp: 1000,
    badgeColor: "text-[var(--accent-go)] border-[var(--accent-go-border)] bg-[var(--accent-go-soft)]",
  };
}

export function ProgressProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<ProgressState>(DEFAULT_STATE);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ProgressState>;
        setState({
          completedTasks: Array.isArray(parsed.completedTasks) ? parsed.completedTasks : [],
          savedCode: parsed.savedCode && typeof parsed.savedCode === "object" ? parsed.savedCode : {},
          unlockedHints: parsed.unlockedHints && typeof parsed.unlockedHints === "object" ? parsed.unlockedHints : {},
          lastTaskId: typeof parsed.lastTaskId === "string" ? parsed.lastTaskId : null,
        });
      }
    } catch {
      // ignore corrupted storage
    }
    setHydrated(true);
  }, []);

  const persist = useCallback((updater: (prev: ProgressState) => ProgressState) => {
    setState((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota error
      }
      return next;
    });
  }, []);

  const completedSet = useMemo(() => new Set(state.completedTasks), [state.completedTasks]);

  const xp = useMemo(() => {
    return TASKS.reduce((acc, task) => (completedSet.has(task.id) ? acc + task.xp : acc), 0);
  }, [completedSet]);

  const totalXp = useMemo(() => getTotalCourseXP(), []);
  const rank = useMemo(() => computeRank(xp), [xp]);

  const markTaskCompleted = useCallback(
    (taskId: string) => {
      persist((prev) => {
        if (prev.completedTasks.includes(taskId)) return prev;
        return { ...prev, completedTasks: [...prev.completedTasks, taskId] };
      });
    },
    [persist]
  );

  const getSavedCode = useCallback(
    (taskId: string, fallback: string) => {
      return state.savedCode[taskId] ?? fallback;
    },
    [state.savedCode]
  );

  const saveCode = useCallback(
    (taskId: string, code: string) => {
      persist((prev) => ({
        ...prev,
        savedCode: { ...prev.savedCode, [taskId]: code },
      }));
    },
    [persist]
  );

  const resetTaskCode = useCallback(
    (taskId: string) => {
      persist((prev) => {
        const nextSaved = { ...prev.savedCode };
        delete nextSaved[taskId];
        return { ...prev, savedCode: nextSaved };
      });
    },
    [persist]
  );

  const getUnlockedHints = useCallback(
    (taskId: string) => state.unlockedHints[taskId] ?? [],
    [state.unlockedHints]
  );

  const unlockHint = useCallback(
    (taskId: string, level: number) => {
      persist((prev) => {
        const cur = prev.unlockedHints[taskId] ?? [];
        if (cur.includes(level)) return prev;
        return {
          ...prev,
          unlockedHints: { ...prev.unlockedHints, [taskId]: [...cur, level] },
        };
      });
    },
    [persist]
  );

  const setLastTask = useCallback(
    (taskId: string) => {
      persist((prev) => (prev.lastTaskId === taskId ? prev : { ...prev, lastTaskId: taskId }));
    },
    [persist]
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

  const value: ProgressContextValue = {
    hydrated,
    completedTasks: completedSet,
    xp,
    totalXp,
    rank,
    lastTaskId: state.lastTaskId,
    markTaskCompleted,
    getSavedCode,
    saveCode,
    resetTaskCode,
    getUnlockedHints,
    unlockHint,
    setLastTask,
    getModuleProgress,
  };

  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
}

export function useProgress() {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error("useProgress must be used inside ProgressProvider");
  return ctx;
}
