import { formatGoCode } from "@/lib/go-runner";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { code?: string };
    if (typeof body.code !== "string") {
      return Response.json({ ok: false, error: "Поле code обязательно" }, { status: 400 });
    }
    const result = await formatGoCode(body.code);
    return Response.json(result);
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Ошибка форматирования" },
      { status: 500 }
    );
  }
}
