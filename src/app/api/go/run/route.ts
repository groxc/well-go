import { getTaskById } from "@/data/course";
import { runGoSandbox, runGoTaskTests } from "@/lib/go-runner";
import { runStaticRules } from "@/lib/proto-validator";
import { runSqlSandbox, runSqlTask } from "@/lib/sql-runner";
import { runTsSandbox, runTsTaskTests } from "@/lib/ts-runner";

interface RunRequestBody {
  mode?: "task" | "sandbox" | "sql-sandbox" | "ts-sandbox";
  taskId?: string;
  code?: string;
  enableRace?: boolean;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as RunRequestBody;
    const code = body.code;

    if (typeof code !== "string" || code.length > 100_000) {
      return Response.json(
        { ok: false, error: "Некорректный или слишком большой код" },
        { status: 400 }
      );
    }

    if (body.mode === "sandbox") {
      const result = await runGoSandbox(code, Boolean(body.enableRace));
      return Response.json(result);
    }

    if (body.mode === "sql-sandbox") {
      const result = runSqlSandbox(code);
      return Response.json(result);
    }

    if (body.mode === "ts-sandbox") {
      const result = await runTsSandbox(code);
      return Response.json(result);
    }

    if (!body.taskId) {
      return Response.json({ ok: false, error: "Не указан taskId" }, { status: 400 });
    }

    const task = getTaskById(body.taskId);
    if (!task) {
      return Response.json({ ok: false, error: `Задача '${body.taskId}' не найдена` }, { status: 404 });
    }

    if (task.kind === "sql-exec") {
      if (!task.sqlConfig) {
        return Response.json({ ok: false, error: "Для SQL-задачи не настроена схема" }, { status: 500 });
      }
      const result = runSqlTask({
        userSql: code,
        solutionSql: task.solutionCode,
        config: task.sqlConfig,
        staticChecks: task.staticChecks,
        entryFile: task.entryFile,
      });
      return Response.json(result);
    }

    if (task.kind === "ts-test") {
      if (!task.tsTestCode) {
        return Response.json({ ok: false, error: "Для TS-задачи не настроены тесты" }, { status: 500 });
      }
      const result = await runTsTaskTests({
        userCode: code,
        entryFile: task.entryFile,
        testCode: task.tsTestCode,
        staticChecks: task.staticChecks,
      });
      return Response.json(result);
    }

    if (task.kind === "proto-check" || task.kind === "yaml-check") {
      const result = runStaticRules(
        code,
        task.staticChecks ?? [],
        task.entryFile,
        task.kind
      );
      return Response.json(result);
    }

    if (!task.goTestCode) {
      return Response.json(
        { ok: false, error: "Для задачи не настроены Go-тесты" },
        { status: 500 }
      );
    }

    const result = await runGoTaskTests({
      userCode: code,
      entryFile: task.entryFile,
      testCode: task.goTestCode,
      supportCode: task.goSupportCode,
      enableRace: body.enableRace ?? task.enableRaceFlag,
      staticChecks: task.staticChecks,
    });

    return Response.json(result);
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : "Внутренняя ошибка запуска" },
      { status: 500 }
    );
  }
}
