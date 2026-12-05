import { getDb, getProfileState } from "@/lib/db";

export async function GET() {
  try {
    const state = getProfileState(1);
    return Response.json({ ok: true, ...state });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "DB read error" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      name?: string;
      handle?: string;
      avatarEmoji?: string;
      goal?: string;
      dailyTarget?: number;
      bio?: string;
      theme?: "dark" | "light" | "crimson";
      lastTaskId?: string | null;
    };

    const db = getDb();
    const sets: string[] = [];
    const vals: (string | number | null)[] = [];

    if (typeof body.name === "string" && body.name.trim()) {
      sets.push("name = ?");
      vals.push(body.name.trim().slice(0, 60));
    }
    if (typeof body.handle === "string" && body.handle.trim()) {
      sets.push("handle = ?");
      vals.push(body.handle.trim().slice(0, 40));
    }
    if (typeof body.avatarEmoji === "string" && body.avatarEmoji.trim()) {
      sets.push("avatar_emoji = ?");
      vals.push(body.avatarEmoji.trim().slice(0, 8));
    }
    if (typeof body.goal === "string") {
      sets.push("goal = ?");
      vals.push(body.goal.trim().slice(0, 120));
    }
    if (typeof body.dailyTarget === "number" && Number.isFinite(body.dailyTarget)) {
      sets.push("daily_target = ?");
      vals.push(Math.max(1, Math.min(20, Math.round(body.dailyTarget))));
    }
    if (typeof body.bio === "string") {
      sets.push("bio = ?");
      vals.push(body.bio.slice(0, 500));
    }
    if (body.theme === "dark" || body.theme === "light" || body.theme === "crimson") {
      sets.push("theme = ?");
      vals.push(body.theme);
    }
    if (body.lastTaskId !== undefined) {
      sets.push("last_task_id = ?");
      vals.push(body.lastTaskId);
    }

    if (sets.length > 0) {
      sets.push("updated_at = datetime('now')");
      vals.push(1);
      db.prepare(`UPDATE profiles SET ${sets.join(", ")} WHERE id = ?`).run(...vals);
    }

    return Response.json({ ok: true, ...getProfileState(1) });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "DB update error" },
      { status: 500 }
    );
  }
}
