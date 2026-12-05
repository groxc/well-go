import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { EditorDiagnostic, RunResult, StaticCheckRule, TestCaseResult } from "@/types/course";

const execFileAsync = promisify(execFile);
const TS_TIMEOUT_MS = 10_000;
const MAX_BUFFER = 512 * 1024;

function cleanPaths(text: string, tmpDir: string): string {
  return text.split(tmpDir).join(".");
}

function parseBunTestOutput(combined: string): TestCaseResult[] {
  const results: TestCaseResult[] = [];
  const lines = combined.split("\n");
  for (const raw of lines) {
    const line = raw.trim();
    const passMatch = line.match(/^\(pass\)\s+(.+?)(?:\s+\[([^\]]+)\])?$/);
    if (passMatch) {
      results.push({
        name: passMatch[1].trim(),
        passed: true,
        duration: passMatch[2] || "0ms",
      });
      continue;
    }
    const failMatch = line.match(/^\(fail\)\s+(.+?)(?:\s+\[([^\]]+)\])?$/);
    if (failMatch) {
      results.push({
        name: failMatch[1].trim(),
        passed: false,
        duration: failMatch[2] || "0ms",
      });
    }
  }
  return results;
}

function parseTsDiagnostics(combined: string, entryFile: string): EditorDiagnostic[] {
  const diagnostics: EditorDiagnostic[] = [];
  const seen = new Set<string>();
  const lines = combined.split("\n");
  const re = /([A-Za-z0-9_.-]+\.tsx?):(\d+):(\d+)/;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (
      line.includes("error:") ||
      line.includes("SyntaxError:") ||
      line.includes("ReferenceError:") ||
      line.includes("TypeError:")
    ) {
      const m = line.match(re) || lines[i + 1]?.match(re) || lines[i - 1]?.match(re);
      const file = m?.[1] && !m[1].includes(".test.") ? m[1] : entryFile;
      const ln = m ? Number(m[2]) : 1;
      const col = m ? Number(m[3]) : 1;
      const msg = line.trim();
      const key = `${file}:${ln}:${msg}`;
      if (!seen.has(key)) {
        seen.add(key);
        diagnostics.push({ file, line: ln, column: col, severity: "error", message: msg });
      }
    }
  }
  return diagnostics;
}

export async function runTsTaskTests(params: {
  userCode: string;
  entryFile: string;
  testCode: string;
  staticChecks?: StaticCheckRule[];
}): Promise<RunResult> {
  const started = Date.now();
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), `goforge-ts-${randomUUID().slice(0, 8)}-`));
  const entryFile = params.entryFile || "solution.ts";

  try {
    const projectNodeModules = path.resolve(process.cwd(), "node_modules");
    await fs.symlink(projectNodeModules, path.join(/*turbopackIgnore: true*/ tmpDir, "node_modules"), "dir");
    await fs.writeFile(path.join(/*turbopackIgnore: true*/ tmpDir, entryFile), params.userCode, "utf8");
    await fs.writeFile(path.join(/*turbopackIgnore: true*/ tmpDir, "solution.test.ts"), params.testCode, "utf8");

    let stdout = "";
    let stderr = "";
    let exitOk = true;

    try {
      const res = await execFileAsync("bun", ["test", "solution.test.ts"], {
        cwd: tmpDir,
        timeout: TS_TIMEOUT_MS,
        maxBuffer: MAX_BUFFER,
        env: { ...process.env, NO_COLOR: "1" },
      });
      stdout = cleanPaths(res.stdout || "", tmpDir);
      stderr = cleanPaths(res.stderr || "", tmpDir);
    } catch (err: unknown) {
      exitOk = false;
      const e = err as { stdout?: string; stderr?: string; killed?: boolean; message?: string };
      stdout = cleanPaths(e.stdout || "", tmpDir);
      stderr = cleanPaths(e.stderr || "", tmpDir);
      if (e.killed) {
        stderr += "\n⏱️ Превышен таймаут выполнения (10s)";
      } else if (!stdout && !stderr && e.message) {
        stderr = cleanPaths(e.message, tmpDir);
      }
    }

    const combined = `${stdout}\n${stderr}`;
    const tests = parseBunTestOutput(combined);
    const diagnostics = exitOk ? [] : parseTsDiagnostics(combined, entryFile);

    // Attach failure details if tests failed without per-test output
    if (!exitOk && tests.length > 0) {
      const failDetails = combined
        .split("\n")
        .filter((l) => l.includes("Expected:") || l.includes("Received:") || l.includes("error:"))
        .slice(0, 8)
        .join("\n");
      for (const t of tests) {
        if (!t.passed && !t.output && failDetails) {
          t.output = failDetails;
        }
      }
    }

    if (params.staticChecks && params.staticChecks.length > 0) {
      const cleanCode = params.userCode
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\/\/.*$/gm, "");
      for (const rule of params.staticChecks) {
        let passed = true;
        for (const pat of rule.mustMatch ?? []) {
          if (!new RegExp(pat, "ms").test(cleanCode)) {
            passed = false;
            break;
          }
        }
        if (passed && rule.anyMatch && rule.anyMatch.length > 0) {
          if (!rule.anyMatch.some((pat) => new RegExp(pat, "ms").test(cleanCode))) passed = false;
        }
        if (passed) {
          for (const pat of rule.mustNotMatch ?? []) {
            if (new RegExp(pat, "ms").test(cleanCode)) {
              passed = false;
              break;
            }
          }
        }
        tests.push({
          name: `[Code Quality] ${rule.name}`,
          passed,
          duration: "0ms",
          output: passed ? rule.description : rule.failureHint,
        });
      }
    }

    const passedAll = exitOk && tests.length > 0 && tests.every((t) => t.passed);

    return {
      ok: true,
      passedAll,
      mode: "ts-test",
      durationMs: Date.now() - started,
      tests,
      stdout,
      stderr,
      diagnostics,
    };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function runTsSandbox(code: string): Promise<RunResult> {
  const started = Date.now();
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), `goforge-tssbx-${randomUUID().slice(0, 8)}-`));

  try {
    const projectNodeModules = path.resolve(process.cwd(), "node_modules");
    await fs.symlink(projectNodeModules, path.join(/*turbopackIgnore: true*/ tmpDir, "node_modules"), "dir");
    await fs.writeFile(path.join(/*turbopackIgnore: true*/ tmpDir, "main.ts"), code, "utf8");

    let stdout = "";
    let stderr = "";
    let exitOk = true;

    try {
      const res = await execFileAsync("bun", ["run", "main.ts"], {
        cwd: tmpDir,
        timeout: TS_TIMEOUT_MS,
        maxBuffer: MAX_BUFFER,
        env: { ...process.env, NO_COLOR: "1" },
      });
      stdout = cleanPaths(res.stdout || "", tmpDir);
      stderr = cleanPaths(res.stderr || "", tmpDir);
    } catch (err: unknown) {
      exitOk = false;
      const e = err as { stdout?: string; stderr?: string; message?: string };
      stdout = cleanPaths(e.stdout || "", tmpDir);
      stderr = cleanPaths(e.stderr || "", tmpDir);
      if (!stdout && !stderr && e.message) stderr = cleanPaths(e.message, tmpDir);
    }

    return {
      ok: true,
      passedAll: exitOk,
      mode: "ts-sandbox",
      durationMs: Date.now() - started,
      tests: [],
      stdout,
      stderr,
      diagnostics: exitOk ? [] : parseTsDiagnostics(`${stdout}\n${stderr}`, "main.ts"),
    };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}
