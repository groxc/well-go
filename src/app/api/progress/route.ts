import { getDb, getProfileState } from "@/lib/db";

interface ProgressActionBody {
  action:
    | "save_code"
    | "reset_code"
    | "complete_task"
    | "record_run"
    | "unlock_hint"
    | "migrate_local"
    | "reset_course";
  taskId?: string;
  code?: string;
  durationMs?: number;
  passed?: boolean;
  hintLevel?: number;
  taskIds?: string[];
  // For one-time localStorage -> SQLite migration
  completedTasks?: string[];
  savedCode?: Record<string, string>;
  unlockedHints?: Record<string, number[]>;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ProgressActionBody;
    const db = getDb();

    switch (body.action) {
      case "save_code": {
        if (!body.taskId || typeof body.code !== "string") {
          return Response.json({ ok: false, error: "taskId and code required" }, { status: 400 });
        }
        db.prepare(
          `INSERT INTO task_progress (profile_id, task_id, status, saved_code, updated_at)
           VALUES (1, ?, 'in_progress', ?, datetime('now'))
           ON CONFLICT(profile_id, task_id) DO UPDATE SET
             saved_code = excluded.saved_code,
             updated_at = datetime('now')`
        ).run(body.taskId, body.code);
        break;
      }

      case "reset_code": {
        if (!body.taskId) {
          return Response.json({ ok: false, error: "taskId required" }, { status: 400 });
        }
        db.prepare(
          `UPDATE task_progress SET saved_code = NULL, updated_at = datetime('now')
           WHERE profile_id = 1 AND task_id = ?`
        ).run(body.taskId);
        break;
      }

      case "record_run": {
        if (!body.taskId) {
          return Response.json({ ok: false, error: "taskId required" }, { status: 400 });
        }
        const dur = Math.max(0, Math.round(body.durationMs ?? 0));
        const passed = Boolean(body.passed);

        db.prepare(
          `INSERT INTO task_progress (profile_id, task_id, status, attempts, best_duration_ms, completed_at, updated_at)
           VALUES (1, ?, ?, 1, ?, ?, datetime('now'))
           ON CONFLICT(profile_id, task_id) DO UPDATE SET
             attempts = task_progress.attempts + 1,
             status = CASE WHEN excluded.status = 'completed' THEN 'completed' ELSE task_progress.status END,
             best_duration_ms = CASE
               WHEN excluded.status = 'completed' AND (task_progress.best_duration_ms IS NULL OR excluded.best_duration_ms < task_progress.best_duration_ms)
               THEN excluded.best_duration_ms
               ELSE task_progress.best_duration_ms
             END,
             completed_at = COALESCE(task_progress.completed_at, excluded.completed_at),
             updated_at = datetime('now')`
        ).run(
          body.taskId,
          passed ? "completed" : "in_progress",
          passed ? dur : null,
          passed ? new Date().toISOString() : null
        );

        db.prepare(
          `INSERT INTO activity_log (profile_id, task_id, event_type, passed, duration_ms)
           VALUES (1, ?, ?, ?, ?)`
        ).run(body.taskId, passed ? "solve" : "run", passed ? 1 : 0, dur);
        break;
      }

      case "complete_task": {
        if (!body.taskId) {
          return Response.json({ ok: false, error: "taskId required" }, { status: 400 });
        }
        db.prepare(
          `INSERT INTO task_progress (profile_id, task_id, status, completed_at, updated_at)
           VALUES (1, ?, 'completed', datetime('now'), datetime('now'))
           ON CONFLICT(profile_id, task_id) DO UPDATE SET
             status = 'completed',
             completed_at = COALESCE(task_progress.completed_at, datetime('now')),
             updated_at = datetime('now')`
        ).run(body.taskId);
        break;
      }

      case "unlock_hint": {
        if (!body.taskId || typeof body.hintLevel !== "number") {
          return Response.json({ ok: false, error: "taskId and hintLevel required" }, { status: 400 });
        }
        db.prepare(
          `INSERT OR IGNORE INTO unlocked_hints (profile_id, task_id, hint_level) VALUES (1, ?, ?)`
        ).run(body.taskId, body.hintLevel);
        break;
      }

      case "migrate_local": {
        const completed = Array.isArray(body.completedTasks) ? body.completedTasks : [];
        const saved = body.savedCode && typeof body.savedCode === "object" ? body.savedCode : {};
        const hints = body.unlockedHints && typeof body.unlockedHints === "object" ? body.unlockedHints : {};

        for (const tid of completed) {
          db.prepare(
            `INSERT OR IGNORE INTO task_progress (profile_id, task_id, status, completed_at, updated_at)
             VALUES (1, ?, 'completed', datetime('now'), datetime('now'))`
          ).run(tid);
        }
        for (const [tid, code] of Object.entries(saved)) {
          if (typeof code !== "string") continue;
          db.prepare(
            `INSERT INTO task_progress (profile_id, task_id, status, saved_code, updated_at)
             VALUES (1, ?, 'in_progress', ?, datetime('now'))
             ON CONFLICT(profile_id, task_id) DO UPDATE SET
               saved_code = COALESCE(task_progress.saved_code, excluded.saved_code)`
          ).run(tid, code);
        }
        for (const [tid, levels] of Object.entries(hints)) {
          if (!Array.isArray(levels)) continue;
          for (const lvl of levels) {
            db.prepare(
              `INSERT OR IGNORE INTO unlocked_hints (profile_id, task_id, hint_level) VALUES (1, ?, ?)`
            ).run(tid, Number(lvl));
          }
        }
        break;
      }

      case "reset_course": {
        const ids = Array.isArray(body.taskIds) ? body.taskIds : [];
        if (ids.length > 0) {
          const placeholders = ids.map(() => "?").join(",");
          db.prepare(`DELETE FROM task_progress WHERE profile_id = 1 AND task_id IN (${placeholders})`).run(...ids);
          db.prepare(`DELETE FROM unlocked_hints WHERE profile_id = 1 AND task_id IN (${placeholders})`).run(...ids);
        }
        break;
      }

      default:
        return Response.json({ ok: false, error: "Unknown action" }, { status: 400 });
    }

    return Response.json({ ok: true, ...getProfileState(1) });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "DB progress error" },
      { status: 500 }
    );
  }
}
