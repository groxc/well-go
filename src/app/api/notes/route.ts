import { getDb, getProfileState } from "@/lib/db";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      title?: string;
      courseId?: "go-backend" | "sql-for-go" | "nextjs-go";
      content?: string;
    };
    const title = (body.title ?? "").trim();
    if (!title) {
      return Response.json({ ok: false, error: "Укажи заголовок заметки" }, { status: 400 });
    }
    const db = getDb();
    const validCourse =
      body.courseId === "sql-for-go" || body.courseId === "nextjs-go" ? body.courseId : "go-backend";
    db.prepare(
      `INSERT INTO study_notes (profile_id, title, course_id, content, updated_at)
       VALUES (1, ?, ?, ?, datetime('now'))`
    ).run(title.slice(0, 120), validCourse, (body.content ?? "").slice(0, 4000));

    return Response.json({ ok: true, ...getProfileState(1) });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "DB note create error" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = Number(searchParams.get("id"));
    if (!Number.isFinite(id) || id <= 0) {
      return Response.json({ ok: false, error: "Invalid note id" }, { status: 400 });
    }
    const db = getDb();
    db.prepare(`DELETE FROM study_notes WHERE profile_id = 1 AND id = ?`).run(id);
    return Response.json({ ok: true, ...getProfileState(1) });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "DB note delete error" },
      { status: 500 }
    );
  }
}
