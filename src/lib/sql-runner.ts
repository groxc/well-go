import { DatabaseSync } from "node:sqlite";
import type {
  EditorDiagnostic,
  RunResult,
  SqlTableResult,
  SqlTaskConfig,
  StaticCheckRule,
  TestCaseResult,
} from "@/types/course";

function stripSqlComments(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/--.*$/gm, "")
    .trim();
}

function splitStatements(sql: string): string[] {
  const statements: string[] = [];
  let cur = "";
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'" && !inDouble) {
      if (inSingle && sql[i + 1] === "'") {
        cur += "''";
        i++;
        continue;
      }
      inSingle = !inSingle;
      cur += ch;
      continue;
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      cur += ch;
      continue;
    }
    if (ch === ";" && !inSingle && !inDouble) {
      const trimmed = cur.trim();
      if (trimmed) statements.push(trimmed);
      cur = "";
      continue;
    }
    cur += ch;
  }
  const rest = cur.trim();
  if (rest) statements.push(rest);
  return statements;
}

function normalizeCell(v: unknown): string | number | boolean | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "bigint") return Number(v);
  if (typeof v === "number") return Number(v.toFixed(6));
  if (typeof v === "boolean") return v;
  return String(v);
}

function executeAndCollect(db: DatabaseSync, rawSql: string): SqlTableResult {
  const clean = stripSqlComments(rawSql);
  const stmts = splitStatements(clean);
  if (stmts.length === 0) {
    throw new Error("Пустой SQL-запрос — напиши SQL-инструкцию");
  }

  let lastColumns: string[] = [];
  let lastRows: (string | number | boolean | null)[][] = [];

  for (const stmt of stmts) {
    const prepared = db.prepare(stmt);
    const hasOutput =
      /^(SELECT|WITH|EXPLAIN|PRAGMA|VALUES)\b/i.test(stmt) ||
      /\bRETURNING\b/i.test(stmt);

    if (hasOutput) {
      const objs = prepared.all() as Record<string, unknown>[];
      if (objs.length > 0) {
        lastColumns = Object.keys(objs[0]);
        lastRows = objs.map((row) => lastColumns.map((c) => normalizeCell(row[c])));
      } else {
        // Still try to infer columns if supported, else empty
        lastColumns = [];
        lastRows = [];
      }
    } else {
      prepared.run();
    }
  }

  return { columns: lastColumns, rows: lastRows };
}

function formatTableAscii(tbl: SqlTableResult): string {
  if (tbl.columns.length === 0) return "(0 строк)";
  const header = tbl.columns.join(" | ");
  const sep = tbl.columns.map((c) => "-".repeat(Math.max(3, c.length))).join("-+-");
  const body = tbl.rows
    .slice(0, 30)
    .map((r) => r.map((v) => (v === null ? "NULL" : String(v))).join(" | "))
    .join("\n");
  return `${header}\n${sep}\n${body}`;
}

function serializeRows(rows: (string | number | boolean | null)[][], orderMatters: boolean): string {
  const normalized = rows.map((r) => JSON.stringify(r));
  if (!orderMatters) {
    normalized.sort();
  }
  return JSON.stringify(normalized);
}

function getExplainPlan(db: DatabaseSync, querySql: string): string[] {
  const clean = stripSqlComments(querySql).replace(/;+\s*$/, "");
  const rows = db.prepare(`EXPLAIN QUERY PLAN ${clean}`).all() as Record<string, unknown>[];
  return rows.map((r) => String(r.detail ?? Object.values(r).join(" ")));
}

function runStaticSqlChecks(userSql: string, rules: StaticCheckRule[]): TestCaseResult[] {
  const clean = stripSqlComments(userSql);
  const out: TestCaseResult[] = [];
  for (const rule of rules) {
    let passed = true;
    if (rule.mustMatch) {
      for (const pat of rule.mustMatch) {
        if (!new RegExp(pat, "ims").test(clean)) {
          passed = false;
          break;
        }
      }
    }
    if (passed && rule.anyMatch && rule.anyMatch.length > 0) {
      if (!rule.anyMatch.some((pat) => new RegExp(pat, "ims").test(clean))) {
        passed = false;
      }
    }
    if (passed && rule.mustNotMatch) {
      for (const pat of rule.mustNotMatch) {
        if (new RegExp(pat, "ims").test(clean)) {
          passed = false;
          break;
        }
      }
    }
    out.push({
      name: `[SQL Best Practice] ${rule.name}`,
      passed,
      duration: "0.00s",
      output: passed ? rule.description : rule.failureHint,
    });
  }
  return out;
}

export function runSqlTask(params: {
  userSql: string;
  solutionSql: string;
  config: SqlTaskConfig;
  staticChecks?: StaticCheckRule[];
  entryFile?: string;
}): RunResult {
  const started = Date.now();
  const filename = params.entryFile || "query.sql";
  const tests: TestCaseResult[] = [];
  const diagnostics: EditorDiagnostic[] = [];
  const logs: string[] = [];
  let sqlTable: SqlTableResult | undefined;

  const initDb = () => {
    const db = new DatabaseSync(":memory:");
    db.exec("PRAGMA foreign_keys = ON;");
    if (params.config.schemaSql.trim()) {
      db.exec(params.config.schemaSql);
    }
    if (params.config.seedSql?.trim()) {
      db.exec(params.config.seedSql);
    }
    return db;
  };

  try {
    if (params.config.mode === "query") {
      const userDb = initDb();
      const expectedDb = initDb();

      const userResult = executeAndCollect(userDb, params.userSql);
      const expectedResult = executeAndCollect(expectedDb, params.solutionSql);
      sqlTable = userResult;

      tests.push({
        name: "Выполнение SQL без ошибок",
        passed: true,
        duration: "0.00s",
        output: `Возвращено строк: ${userResult.rows.length}`,
      });

      // Compare columns (case-insensitive)
      const userCols = userResult.columns.map((c) => c.toLowerCase());
      const expCols = expectedResult.columns.map((c) => c.toLowerCase());
      const colsMatch = JSON.stringify(userCols) === JSON.stringify(expCols);
      tests.push({
        name: "Соответствие колонок результата",
        passed: colsMatch,
        duration: "0.00s",
        output: colsMatch
          ? `Колонки: ${userResult.columns.join(", ")}`
          : `Получено: [${userResult.columns.join(", ")}]\nОжидалось: [${expectedResult.columns.join(", ")}]`,
      });

      // Compare rows
      const orderMatters = params.config.orderMatters ?? true;
      const rowsMatch =
        serializeRows(userResult.rows, orderMatters) ===
        serializeRows(expectedResult.rows, orderMatters);

      tests.push({
        name: orderMatters ? "Точное совпадение строк и сортировки" : "Совпадение набора строк",
        passed: rowsMatch,
        duration: "0.00s",
        output: rowsMatch
          ? `Все ${expectedResult.rows.length} строк совпадают с эталоном!`
          : `Ожидаемый результат:\n${formatTableAscii(expectedResult)}`,
      });

      // Optional state verification after mutation (INSERT/UPDATE/UPSERT)
      if (params.config.verifyStateSql) {
        const userState = executeAndCollect(userDb, params.config.verifyStateSql);
        const expState = executeAndCollect(expectedDb, params.config.verifyStateSql);
        const stateMatch =
          serializeRows(userState.rows, true) === serializeRows(expState.rows, true);
        tests.push({
          name: "Состояние таблицы после мутации",
          passed: stateMatch,
          duration: "0.00s",
          output: stateMatch
            ? "Данные в таблице обновлены корректно"
            : `Ожидаемое состояние таблицы:\n${formatTableAscii(expState)}`,
        });
      }

      // Optional EXPLAIN QUERY PLAN check
      if (params.config.explainMustMatch || params.config.explainMustNotMatch) {
        const plan = getExplainPlan(userDb, params.config.explainTargetSql || params.userSql);
        sqlTable.explainPlan = plan;
        const planText = plan.join("\n");
        let planOk = true;
        for (const p of params.config.explainMustMatch ?? []) {
          if (!new RegExp(p, "i").test(planText)) planOk = false;
        }
        for (const p of params.config.explainMustNotMatch ?? []) {
          if (new RegExp(p, "i").test(planText)) planOk = false;
        }
        tests.push({
          name: "EXPLAIN QUERY PLAN (использование индекса)",
          passed: planOk,
          duration: "0.00s",
          output: `План выполнения:\n${planText}`,
        });
      }

      logs.push(formatTableAscii(userResult));
      if (sqlTable.explainPlan) {
        logs.push("\nEXPLAIN QUERY PLAN:\n" + sqlTable.explainPlan.join("\n"));
      }

      userDb.close();
      expectedDb.close();
    } else if (params.config.mode === "ddl-test") {
      const db = initDb();
      const clean = stripSqlComments(params.userSql);
      if (!clean) throw new Error("Пустой DDL-скрипт");
      db.exec(clean);

      tests.push({
        name: "Применение DDL-схемы без ошибок",
        passed: true,
        duration: "0.00s",
        output: "Таблицы и констрейнты созданы",
      });

      for (const assertion of params.config.ddlAssertions ?? []) {
        let succeeded = false;
        let errMsg = "";
        try {
          db.exec(assertion.sql);
          succeeded = true;
        } catch (e) {
          errMsg = e instanceof Error ? e.message : String(e);
        }
        const passed = succeeded === assertion.expectSuccess;
        tests.push({
          name: assertion.name,
          passed,
          duration: "0.00s",
          output: passed
            ? assertion.expectSuccess
              ? "Операция успешно прошла"
              : `БД корректно отклонила невалидные данные (${errMsg})`
            : assertion.failureHint + (errMsg ? `\nОшибка БД: ${errMsg}` : ""),
        });
      }

      logs.push("DDL проверки выполнены.");
      db.close();
    } else if (params.config.mode === "index-test") {
      const db = initDb();
      const clean = stripSqlComments(params.userSql);
      if (!clean) throw new Error("Напиши инструкцию CREATE INDEX");
      db.exec(clean);

      tests.push({
        name: "Создание индекса без ошибок",
        passed: true,
        duration: "0.00s",
        output: "Индекс успешно создан",
      });

      const target = params.config.explainTargetSql || "SELECT 1";
      const plan = getExplainPlan(db, target);
      const planText = plan.join("\n");
      sqlTable = {
        columns: ["EXPLAIN QUERY PLAN"],
        rows: plan.map((line) => [line]),
        explainPlan: plan,
      };

      let planOk = true;
      for (const p of params.config.explainMustMatch ?? []) {
        if (!new RegExp(p, "i").test(planText)) planOk = false;
      }
      for (const p of params.config.explainMustNotMatch ?? []) {
        if (new RegExp(p, "i").test(planText)) planOk = false;
      }

      tests.push({
        name: "Планировщик использует индекс (SEARCH USING INDEX)",
        passed: planOk,
        duration: "0.00s",
        output: planOk
          ? `Отлично! План:\n${planText}`
          : `Индекс не подошёл под запрос!\nТекущий план:\n${planText}`,
      });

      logs.push("Target Query:\n" + target + "\n\nEXPLAIN QUERY PLAN:\n" + planText);
      db.close();
    }

    if (params.staticChecks && params.staticChecks.length > 0) {
      tests.push(...runStaticSqlChecks(params.userSql, params.staticChecks));
    }

    const passedAll = diagnostics.length === 0 && tests.length > 0 && tests.every((t) => t.passed);
    return {
      ok: true,
      passedAll,
      mode: "sql-exec",
      durationMs: Date.now() - started,
      tests,
      stdout: logs.join("\n"),
      stderr: "",
      diagnostics,
      sqlTable,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    diagnostics.push({
      file: filename,
      line: 1,
      column: 1,
      severity: "error",
      message: msg,
    });
    return {
      ok: true,
      passedAll: false,
      mode: "sql-exec",
      durationMs: Date.now() - started,
      tests: [
        {
          name: "Ошибка выполнения SQL",
          passed: false,
          duration: "0.00s",
          output: msg,
        },
      ],
      stdout: "",
      stderr: msg,
      diagnostics,
    };
  }
}

export const SQL_SANDBOX_SCHEMA = `
CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  tier TEXT NOT NULL DEFAULT 'free',
  created_at TEXT NOT NULL
);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  status TEXT NOT NULL,
  amount_minor INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE ledger_entries (
  id INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL,
  delta INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

INSERT INTO users (id, name, email, tier, created_at) VALUES
  (1, 'Алиса', 'alice@go.dev', 'pro', '2026-01-01'),
  (2, 'Борис', 'bob@go.dev', 'free', '2026-01-05'),
  (3, 'Вера', 'vera@go.dev', 'pro', '2026-01-10'),
  (4, 'Глеб', 'gleb@go.dev', 'free', '2026-01-15');

INSERT INTO orders (id, user_id, status, amount_minor, created_at) VALUES
  (101, 1, 'paid', 12000, '2026-02-01'),
  (102, 1, 'paid', 8500, '2026-02-04'),
  (103, 1, 'canceled', 4000, '2026-02-05'),
  (104, 2, 'paid', 3200, '2026-02-06'),
  (105, 3, 'pending', 9900, '2026-02-08');

INSERT INTO ledger_entries (id, account_id, delta, created_at) VALUES
  (1, 10, 5000, '2026-02-01T10:00:00Z'),
  (2, 10, -1200, '2026-02-01T11:00:00Z'),
  (3, 10, 3000, '2026-02-02T09:00:00Z'),
  (4, 20, 10000, '2026-02-01T12:00:00Z'),
  (5, 20, -2500, '2026-02-03T15:00:00Z');
`;

export function runSqlSandbox(sql: string): RunResult {
  const started = Date.now();
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("PRAGMA foreign_keys = ON;");
    db.exec(SQL_SANDBOX_SCHEMA);
    const tbl = executeAndCollect(db, sql);
    return {
      ok: true,
      passedAll: true,
      mode: "sql-sandbox",
      durationMs: Date.now() - started,
      tests: [],
      stdout: formatTableAscii(tbl),
      stderr: "",
      diagnostics: [],
      sqlTable: tbl,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: true,
      passedAll: false,
      mode: "sql-sandbox",
      durationMs: Date.now() - started,
      tests: [],
      stdout: "",
      stderr: msg,
      diagnostics: [
        { file: "query.sql", line: 1, column: 1, severity: "error", message: msg },
      ],
    };
  } finally {
    db.close();
  }
}
