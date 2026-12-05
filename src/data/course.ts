import type { CourseId, CourseModule, CourseTask, Difficulty } from "@/types/course";
import { goWarmupTasks } from "./modules/go-warmup-tasks";
import { mod1Core, mod1Tasks } from "./modules/mod1-core";
import { mod2Postgres, mod2Tasks } from "./modules/mod2-postgres";
import { mod3Http, mod3Tasks } from "./modules/mod3-http";
import { mod4Proto, mod4Tasks } from "./modules/mod4-proto";
import { mod5Grpc, mod5Tasks } from "./modules/mod5-grpc";
import { nextMod1AppRouter, nextMod1Tasks, nextMod2Tasks, nextMod2Zod } from "./modules/next-mod1-mod2";
import { nextMod3Bff, nextMod3Tasks, nextMod4GrpcProto, nextMod4Tasks } from "./modules/next-mod3-mod4";
import { sqlMod1Joins, sqlMod1Tasks, sqlMod2Tasks, sqlMod2Windows } from "./modules/sql-mod1-mod2";
import { sqlMod3Mutations, sqlMod3Tasks, sqlMod4Indexes, sqlMod4Tasks } from "./modules/sql-mod3-mod4";
import { sqlWarmupTasks } from "./modules/sql-warmup-tasks";

export interface CourseTrack {
  id: CourseId;
  title: string;
  shortTitle: string;
  subtitle: string;
  description: string;
  badge: string;
}

export const DIFFICULTY_RANK: Record<Difficulty, number> = {
  student: 1,
  junior: 2,
  "junior-plus": 3,
  middle: 4,
  "middle-plus": 5,
  senior: 6,
  staff: 7,
};

export const DIFFICULTY_DISPLAY: Record<Difficulty, { label: string; cls: string }> = {
  student: {
    label: "Студент",
    cls: "border-[var(--accent-success-border)] bg-[var(--accent-success-soft)] text-[var(--accent-success)]",
  },
  junior: {
    label: "Junior",
    cls: "border-[var(--accent-success-border)] bg-[var(--accent-success-soft)] text-[var(--accent-success)]",
  },
  "junior-plus": {
    label: "Junior+",
    cls: "border-[var(--accent-go-border)] bg-[var(--accent-go-soft)] text-[var(--accent-go)]",
  },
  middle: {
    label: "Middle",
    cls: "border-[var(--accent-go-border)] bg-[var(--accent-go-soft)] text-[var(--accent-go)]",
  },
  "middle-plus": {
    label: "Middle+",
    cls: "border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]",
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

export const COURSES: CourseTrack[] = [
  {
    id: "go-backend",
    title: "Go Backend Engineering",
    shortTitle: "Go Backend",
    subtitle: "map / for / if · PostgreSQL L1–L4 · net/http · Protobuf · gRPC",
    description:
      "Плавная лестница от Студента и Junior до Senior/Staff: реальный компилятор Go 1.26, -race детектор и продакшн-паттерны.",
    badge: "Основной курс",
  },
  {
    id: "sql-for-go",
    title: "SQL для Go-бэкендера (PostgreSQL)",
    shortTitle: "SQL для Go",
    subtitle: "SELECT & JOIN · CTE & Оконные функции · UPSERT & Keyset · Индексы & EXPLAIN",
    description:
      "Практический курс SQL от базовых выборок (Студент/Junior) до Оконных функций и EXPLAIN QUERY PLAN с живой таблицей результатов.",
    badge: "Курс #2 · Live SQL",
  },
  {
    id: "nextjs-go",
    title: "Next.js + Go (Zod, BFF, gRPC & Proto)",
    shortTitle: "Next.js + Go",
    subtitle: "App Router & Cache · Zod v4 · BFF Proxy · gRPC / Connect-RPC · buf Go+TS",
    description:
      "Все фишки Next.js 16 и реальная связка с Go-микросервисами: Server/Client Components, Zod-валидация, BFF, gRPC-коды и единый Protobuf.",
    badge: "Курс #3 · Next + Go",
  },
];

const goModules: CourseModule[] = [
  mod1Core,
  mod2Postgres,
  mod3Http,
  mod4Proto,
  mod5Grpc,
].map((m) => ({ ...m, courseId: "go-backend" as const }));

const sqlModules: CourseModule[] = [
  sqlMod1Joins,
  sqlMod2Windows,
  sqlMod3Mutations,
  sqlMod4Indexes,
].map((m) => ({ ...m, courseId: "sql-for-go" as const }));

const nextModules: CourseModule[] = [
  nextMod1AppRouter,
  nextMod2Zod,
  nextMod3Bff,
  nextMod4GrpcProto,
].map((m) => ({ ...m, courseId: "nextjs-go" as const }));

export const MODULES: CourseModule[] = [...goModules, ...sqlModules, ...nextModules];

function normalizeModuleTasks(modules: CourseModule[], rawTasks: CourseTask[], courseId: CourseId): CourseTask[] {
  const result: CourseTask[] = [];
  for (const mod of modules) {
    const modList = rawTasks
      .filter((t) => t.moduleSlug === mod.slug)
      .sort((a, b) => {
        const dr = DIFFICULTY_RANK[a.difficulty] - DIFFICULTY_RANK[b.difficulty];
        if (dr !== 0) return dr;
        return a.order - b.order;
      })
      .map((t, idx) => ({
        ...t,
        courseId,
        order: idx + 1,
      }));
    result.push(...modList);
  }
  return result;
}

const rawGoTasks: CourseTask[] = [
  ...goWarmupTasks,
  ...mod1Tasks,
  ...mod2Tasks,
  ...mod3Tasks,
  ...mod4Tasks,
  ...mod5Tasks,
];

const rawSqlTasks: CourseTask[] = [
  ...sqlWarmupTasks,
  ...sqlMod1Tasks,
  ...sqlMod2Tasks,
  ...sqlMod3Tasks,
  ...sqlMod4Tasks,
];

const rawNextTasks: CourseTask[] = [
  ...nextMod1Tasks,
  ...nextMod2Tasks,
  ...nextMod3Tasks,
  ...nextMod4Tasks,
];

const goTasks = normalizeModuleTasks(goModules, rawGoTasks, "go-backend");
const sqlTasks = normalizeModuleTasks(sqlModules, rawSqlTasks, "sql-for-go");
const nextTasks = normalizeModuleTasks(nextModules, rawNextTasks, "nextjs-go");

export const TASKS: CourseTask[] = [...goTasks, ...sqlTasks, ...nextTasks];

export function getCourseById(id: CourseId): CourseTrack {
  return COURSES.find((c) => c.id === id) ?? COURSES[0];
}

export function getModulesByCourse(courseId: CourseId): CourseModule[] {
  return MODULES.filter((m) => (m.courseId ?? "go-backend") === courseId).sort(
    (a, b) => a.order - b.order
  );
}

export function getTasksByCourse(courseId: CourseId): CourseTask[] {
  return TASKS.filter((t) => (t.courseId ?? "go-backend") === courseId);
}

export function getModuleBySlug(slug: string): CourseModule | undefined {
  return MODULES.find((m) => m.slug === slug);
}

export function getTaskById(id: string): CourseTask | undefined {
  return TASKS.find((t) => t.id === id);
}

export function getTasksByModule(moduleSlug: string): CourseTask[] {
  return TASKS.filter((t) => t.moduleSlug === moduleSlug).sort((a, b) => a.order - b.order);
}

export function getAdjacentTasks(taskId: string): {
  prev: CourseTask | null;
  next: CourseTask | null;
} {
  const current = getTaskById(taskId);
  if (!current) return { prev: null, next: null };
  const courseTasks = getTasksByCourse(current.courseId ?? "go-backend");
  const idx = courseTasks.findIndex((t) => t.id === taskId);
  if (idx === -1) return { prev: null, next: null };
  return {
    prev: idx > 0 ? courseTasks[idx - 1] : null,
    next: idx < courseTasks.length - 1 ? courseTasks[idx + 1] : null,
  };
}

export function getTotalCourseXP(courseId?: CourseId): number {
  const list = courseId ? getTasksByCourse(courseId) : TASKS;
  return list.reduce((sum, t) => sum + t.xp, 0);
}
