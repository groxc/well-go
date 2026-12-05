import type { EditorDiagnostic, RunResult, StaticCheckRule, TestCaseResult } from "@/types/course";

function stripComments(source: string, isYaml: boolean): string {
  if (isYaml) {
    return source
      .split("\n")
      .map((line) => line.replace(/#.*$/, ""))
      .join("\n");
  }
  // Remove // and /* */ comments while preserving line count
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/\/\/.*$/gm, "");
}

function validateProtoBasicSyntax(source: string): EditorDiagnostic[] {
  const diagnostics: EditorDiagnostic[] = [];
  const clean = stripComments(source, false);
  const lines = clean.split("\n");

  let braceDepth = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (let c = 0; c < line.length; c++) {
      if (line[c] === "{") braceDepth++;
      if (line[c] === "}") {
        braceDepth--;
        if (braceDepth < 0) {
          diagnostics.push({
            file: "contract.proto",
            line: i + 1,
            column: c + 1,
            severity: "error",
            message: "Лишняя закрывающая скобка '}'",
          });
          braceDepth = 0;
        }
      }
    }

    const trimmed = line.trim();
    if (!trimmed) continue;
    // Detect obvious missing semicolons on proto field/syntax/package/import/option/reserved statements
    const looksLikeStatement =
      /^(syntax|package|import|option|reserved)\s+/.test(trimmed) ||
      (/^(optional\s+|repeated\s+)?(double|float|int32|int64|uint32|uint64|sint32|sint64|fixed32|fixed64|sfixed32|sfixed64|bool|string|bytes|map<[^>]+>|[A-Z][A-Za-z0-9_.]*)\s+[a-z_][a-zA-Z0-9_]*\s*=\s*\d+/.test(
        trimmed
      ));

    if (looksLikeStatement && !trimmed.endsWith(";") && !trimmed.endsWith("{") && !trimmed.includes("returns")) {
      diagnostics.push({
        file: "contract.proto",
        line: i + 1,
        column: line.length,
        severity: "error",
        message: "Ожидается ';' в конце инструкции Protobuf",
      });
    }
  }

  if (braceDepth > 0) {
    diagnostics.push({
      file: "contract.proto",
      line: lines.length,
      column: 1,
      severity: "error",
      message: `Незакрытый блок '{' (не хватает ${braceDepth} закрывающих скобок '}')`,
    });
  }

  return diagnostics;
}

export function runStaticRules(
  code: string,
  rules: StaticCheckRule[],
  filename: string,
  mode: "proto-check" | "yaml-check"
): RunResult {
  const started = Date.now();
  const isYaml = mode === "yaml-check";
  const clean = stripComments(code, isYaml);
  const diagnostics: EditorDiagnostic[] =
    mode === "proto-check" ? validateProtoBasicSyntax(code) : [];

  const tests: TestCaseResult[] = [];
  const logs: string[] = [];

  if (diagnostics.length > 0) {
    logs.push(`✗ Найдены синтаксические ошибки (${diagnostics.length}):`);
    for (const d of diagnostics) {
      logs.push(`  ${filename}:${d.line}:${d.column}: ${d.message}`);
    }
  }

  for (const rule of rules) {
    let passed = diagnostics.length === 0;
    const reasons: string[] = [];

    if (rule.mustMatch) {
      for (const pattern of rule.mustMatch) {
        const re = new RegExp(pattern, "ms");
        if (!re.test(clean)) {
          passed = false;
          reasons.push(rule.failureHint);
          break;
        }
      }
    }

    if (passed && rule.anyMatch && rule.anyMatch.length > 0) {
      const matchedAny = rule.anyMatch.some((pattern) => new RegExp(pattern, "ms").test(clean));
      if (!matchedAny) {
        passed = false;
        reasons.push(rule.failureHint);
      }
    }

    if (passed && rule.mustNotMatch) {
      for (const pattern of rule.mustNotMatch) {
        const re = new RegExp(pattern, "ms");
        if (re.test(clean)) {
          passed = false;
          reasons.push(rule.failureHint);
          break;
        }
      }
    }

    tests.push({
      name: rule.name,
      passed,
      duration: "0.00s",
      output: passed ? rule.description : reasons.join("\n"),
    });

    logs.push(`${passed ? "=== PASS" : "=== FAIL"}: ${rule.name}`);
    if (!passed && reasons.length > 0) {
      logs.push(`    → ${reasons[0]}`);
    }
  }

  const passedAll = diagnostics.length === 0 && tests.every((t) => t.passed);

  return {
    ok: true,
    passedAll,
    mode,
    durationMs: Date.now() - started,
    tests,
    stdout: logs.join("\n"),
    stderr: diagnostics.map((d) => `${filename}:${d.line}:${d.column}: ${d.message}`).join("\n"),
    diagnostics,
  };
}
