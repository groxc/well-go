import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { EditorDiagnostic, RunResult, StaticCheckRule, TestCaseResult } from "@/types/course";

const execFileAsync = promisify(execFile);

const GO_TIMEOUT_MS = 12_000;
const MAX_BUFFER = 512 * 1024;

function buildGoMod(): string {
  const pgxStub = path.resolve(process.cwd(), "go-stubs", "pgx");
  const grpcStub = path.resolve(process.cwd(), "go-stubs", "grpc");
  return `module goforge

go 1.22

require (
	github.com/jackc/pgx/v5 v5.7.0
	google.golang.org/grpc v1.68.0
)

replace github.com/jackc/pgx/v5 => ${pgxStub}
replace google.golang.org/grpc => ${grpcStub}
`;
}

function parseGoDiagnostics(rawOutput: string, defaultFile = "solution.go"): EditorDiagnostic[] {
  const diagnostics: EditorDiagnostic[] = [];
  const seen = new Set<string>();
  const lines = rawOutput.split("\n");

  const re = /(?:\.\/)?([A-Za-z0-9_.-]+\.go):(\d+):(\d+):\s*(.+)$/;
  const reNoCol = /(?:\.\/)?([A-Za-z0-9_.-]+\.go):(\d+):\s*(.+)$/;

  for (const line of lines) {
    const trimmed = line.trim();
    const m = trimmed.match(re);
    if (m) {
      const file = m[1];
      const lineNum = Number(m[2]);
      const colNum = Number(m[3]);
      const msg = m[4].trim();
      const key = `${file}:${lineNum}:${colNum}:${msg}`;
      if (!seen.has(key)) {
        seen.add(key);
        diagnostics.push({
          file: file === "solution_test.go" ? defaultFile : file,
          line: file === "solution_test.go" ? 1 : lineNum,
          column: file === "solution_test.go" ? 1 : colNum,
          severity: "error",
          message: file === "solution_test.go" ? `[Тест не скомпилировался — проверь сигнатуры]: ${msg}` : msg,
        });
      }
      continue;
    }

    const m2 = trimmed.match(reNoCol);
    if (m2 && !trimmed.startsWith("at ") && !trimmed.includes("PASS")) {
      const file = m2[1];
      const lineNum = Number(m2[2]);
      const msg = m2[3].trim();
      if (file.endsWith("_test.go") && !msg.includes("undefined") && !msg.includes("cannot")) {
        continue;
      }
      const key = `${file}:${lineNum}:1:${msg}`;
      if (!seen.has(key)) {
        seen.add(key);
        diagnostics.push({
          file: file === "solution_test.go" ? defaultFile : file,
          line: file === "solution_test.go" ? 1 : lineNum,
          column: 1,
          severity: "error",
          message: msg,
        });
      }
    }
  }

  return diagnostics;
}

function parseGoTestOutput(stdout: string): TestCaseResult[] {
  const results: TestCaseResult[] = [];
  const lines = stdout.split("\n");
  const bufferByTest = new Map<string, string[]>();
  let currentTest: string | null = null;

  for (const line of lines) {
    const runMatch = line.match(/^=== RUN\s+(\S+)/);
    if (runMatch) {
      currentTest = runMatch[1];
      bufferByTest.set(currentTest, []);
      continue;
    }

    const resMatch = line.match(/^\s*---\s+(PASS|FAIL):\s+(\S+)\s+\(([^)]+)\)/);
    if (resMatch) {
      const passed = resMatch[1] === "PASS";
      const name = resMatch[2];
      const duration = resMatch[3];
      const logs = (bufferByTest.get(name) ?? []).join("\n").trim();
      results.push({
        name,
        passed,
        duration,
        output: logs || undefined,
      });
      if (currentTest === name) currentTest = null;
      continue;
    }

    if (currentTest && line.trim() && !line.startsWith("PASS") && !line.startsWith("FAIL") && !line.startsWith("ok\t")) {
      bufferByTest.get(currentTest)?.push(line.trim());
    }
  }

  return results;
}

function cleanTempPaths(text: string, tmpDir: string): string {
  return text.split(tmpDir).join(".");
}

export async function formatGoCode(code: string): Promise<{
  ok: boolean;
  formatted?: string;
  error?: string;
  diagnostics?: EditorDiagnostic[];
}> {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "goforge-fmt-"));
  const filePath = path.join(tmpDir, "solution.go");
  try {
    await fs.writeFile(filePath, code, "utf8");
    const { stdout } = await execFileAsync("gofmt", [filePath], {
      timeout: 5000,
      maxBuffer: MAX_BUFFER,
    });
    return { ok: true, formatted: stdout };
  } catch (err: unknown) {
    const e = err as { stderr?: string; message?: string };
    const stderr = cleanTempPaths(e.stderr || e.message || "gofmt failed", tmpDir);
    return {
      ok: false,
      error: stderr,
      diagnostics: parseGoDiagnostics(stderr, "solution.go"),
    };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function runGoTaskTests(params: {
  userCode: string;
  entryFile: string;
  testCode: string;
  supportCode?: string;
  enableRace?: boolean;
  staticChecks?: StaticCheckRule[];
}): Promise<RunResult> {
  const started = Date.now();
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), `goforge-${randomUUID().slice(0, 8)}-`));

  try {
    await fs.writeFile(path.join(tmpDir, "go.mod"), buildGoMod(), "utf8");
    await fs.writeFile(path.join(/*turbopackIgnore: true*/ tmpDir, params.entryFile || "solution.go"), params.userCode, "utf8");
    await fs.writeFile(path.join(tmpDir, "solution_test.go"), params.testCode, "utf8");
    if (params.supportCode) {
      await fs.writeFile(path.join(tmpDir, "support_test.go"), params.supportCode, "utf8");
    }

    const args = ["test", "-v", "-count=1"];
    if (params.enableRace) {
      args.push("-race");
    }
    args.push("./...");

    let stdout = "";
    let stderr = "";
    let exitOk = true;

    try {
      const res = await execFileAsync("go", args, {
        cwd: tmpDir,
        timeout: GO_TIMEOUT_MS,
        maxBuffer: MAX_BUFFER,
        env: {
          ...process.env,
          GOFLAGS: "-mod=mod",
          GOPROXY: "off",
        },
      });
      stdout = cleanTempPaths(res.stdout || "", tmpDir);
      stderr = cleanTempPaths(res.stderr || "", tmpDir);
    } catch (err: unknown) {
      exitOk = false;
      const e = err as { stdout?: string; stderr?: string; killed?: boolean; signal?: string; message?: string };
      stdout = cleanTempPaths(e.stdout || "", tmpDir);
      stderr = cleanTempPaths(e.stderr || "", tmpDir);
      if (e.killed || e.signal === "SIGTERM") {
        stderr += "\n⏱️ Превышен лимит времени выполнения (12s) — проверь бесконечные циклы или deadlock!";
      } else if (!stdout && !stderr && e.message) {
        stderr = cleanTempPaths(e.message, tmpDir);
      }
    }

    const combined = `${stderr}\n${stdout}`;
    const raceWarning = combined.includes("WARNING: DATA RACE");
    const diagnostics = parseGoDiagnostics(combined, params.entryFile || "solution.go");
    const tests = parseGoTestOutput(stdout);

    // Optional anti-pattern static checks appended as extra test cases
    if (params.staticChecks && params.staticChecks.length > 0 && diagnostics.length === 0) {
      const cleanCode = params.userCode
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\/\/.*$/gm, "");
      for (const rule of params.staticChecks) {
        let passed = true;
        if (rule.mustMatch) {
          for (const pat of rule.mustMatch) {
            if (!new RegExp(pat, "ms").test(cleanCode)) {
              passed = false;
              break;
            }
          }
        }
        if (passed && rule.anyMatch && rule.anyMatch.length > 0) {
          if (!rule.anyMatch.some((pat) => new RegExp(pat, "ms").test(cleanCode))) {
            passed = false;
          }
        }
        if (passed && rule.mustNotMatch) {
          for (const pat of rule.mustNotMatch) {
            if (new RegExp(pat, "ms").test(cleanCode)) {
              passed = false;
              break;
            }
          }
        }
        tests.push({
          name: `[Code Quality] ${rule.name}`,
          passed,
          duration: "0.00s",
          output: passed ? rule.description : rule.failureHint,
        });
      }
    }

    const passedAll =
      exitOk &&
      !raceWarning &&
      diagnostics.length === 0 &&
      tests.length > 0 &&
      tests.every((t) => t.passed);

    return {
      ok: true,
      passedAll,
      mode: "go-test",
      durationMs: Date.now() - started,
      tests,
      stdout,
      stderr,
      diagnostics,
      raceWarning,
    };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function runGoSandbox(code: string, runRace = false): Promise<RunResult> {
  const started = Date.now();
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), `goforge-sbx-${randomUUID().slice(0, 8)}-`));

  try {
    await fs.writeFile(path.join(tmpDir, "go.mod"), buildGoMod(), "utf8");
    const isTestFile = /\bfunc\s+Test[A-Z0-9_]*\s*\(/.test(code);
    const filename = isTestFile ? "main_test.go" : "main.go";
    await fs.writeFile(path.join(tmpDir, filename), code, "utf8");

    const args = isTestFile
      ? ["test", "-v", "-count=1", ...(runRace ? ["-race"] : []), "./..."]
      : ["run", ...(runRace ? ["-race"] : []), "main.go"];

    let stdout = "";
    let stderr = "";
    let exitOk = true;

    try {
      const res = await execFileAsync("go", args, {
        cwd: tmpDir,
        timeout: GO_TIMEOUT_MS,
        maxBuffer: MAX_BUFFER,
        env: {
          ...process.env,
          GOFLAGS: "-mod=mod",
          GOPROXY: "off",
        },
      });
      stdout = cleanTempPaths(res.stdout || "", tmpDir);
      stderr = cleanTempPaths(res.stderr || "", tmpDir);
    } catch (err: unknown) {
      exitOk = false;
      const e = err as { stdout?: string; stderr?: string; killed?: boolean; signal?: string; message?: string };
      stdout = cleanTempPaths(e.stdout || "", tmpDir);
      stderr = cleanTempPaths(e.stderr || "", tmpDir);
      if (e.killed || e.signal === "SIGTERM") {
        stderr += "\n⏱️ Превышен лимит времени выполнения (12s)";
      } else if (!stdout && !stderr && e.message) {
        stderr = cleanTempPaths(e.message, tmpDir);
      }
    }

    const combined = `${stderr}\n${stdout}`;
    const raceWarning = combined.includes("WARNING: DATA RACE");
    const diagnostics = parseGoDiagnostics(combined, filename);
    const tests = isTestFile ? parseGoTestOutput(stdout) : [];

    return {
      ok: true,
      passedAll: exitOk && !raceWarning && diagnostics.length === 0,
      mode: "sandbox",
      durationMs: Date.now() - started,
      tests,
      stdout,
      stderr,
      diagnostics,
      raceWarning,
    };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}
