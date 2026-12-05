import type { CourseModule, CourseTask } from "@/types/course";
import { mod1Core, mod1Tasks } from "./modules/mod1-core";
import { mod2Postgres, mod2Tasks } from "./modules/mod2-postgres";
import { mod3Http, mod3Tasks } from "./modules/mod3-http";
import { mod4Proto, mod4Tasks } from "./modules/mod4-proto";
import { mod5Grpc, mod5Tasks } from "./modules/mod5-grpc";

export const MODULES: CourseModule[] = [
  mod1Core,
  mod2Postgres,
  mod3Http,
  mod4Proto,
  mod5Grpc,
];

export const TASKS: CourseTask[] = [
  ...mod1Tasks,
  ...mod2Tasks,
  ...mod3Tasks,
  ...mod4Tasks,
  ...mod5Tasks,
];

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
  const idx = TASKS.findIndex((t) => t.id === taskId);
  if (idx === -1) return { prev: null, next: null };
  return {
    prev: idx > 0 ? TASKS[idx - 1] : null,
    next: idx < TASKS.length - 1 ? TASKS[idx + 1] : null,
  };
}

export function getTotalCourseXP(): number {
  return TASKS.reduce((sum, t) => sum + t.xp, 0);
}
