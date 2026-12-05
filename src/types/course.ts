export type Difficulty = "middle" | "middle-plus" | "senior" | "staff";

export type TaskKind = "go-test" | "proto-check" | "yaml-check";

export type EditorLanguage = "go" | "protobuf" | "sql" | "yaml";

export interface TheoryBlock {
  id: string;
  title: string;
  badge?: string;
  levelTag?: string; // e.g. "Level 1", "Level 2", "Level 3", "Level 4", "Internals", "Production"
  summary: string;
  paragraphs: string[];
  codeExample?: {
    filename: string;
    language: EditorLanguage;
    code: string;
    caption?: string;
  };
  antiPattern?: {
    title: string;
    badCode: string;
    goodCode: string;
    explanation: string;
  };
  keyTakeaways?: string[];
  comparisonTable?: {
    headers: string[];
    rows: string[][];
  };
}

export interface TaskFile {
  name: string;
  language: EditorLanguage;
  content: string;
  readOnly?: boolean;
}

export interface TaskHint {
  level: 1 | 2 | 3;
  title: string;
  content: string;
  codeSnippet?: string;
}

export interface StaticCheckRule {
  id: string;
  name: string;
  description: string;
  /** Regex pattern(s) that must match (all must match) */
  mustMatch?: string[];
  /** Regex pattern(s) where at least one must match */
  anyMatch?: string[];
  /** Regex pattern(s) that must NOT match (anti-patterns / forbidden constructs) */
  mustNotMatch?: string[];
  /** Custom error hint if check fails */
  failureHint: string;
}

export interface CourseTask {
  id: string;
  moduleSlug: string;
  order: number;
  title: string;
  subtitle: string;
  difficulty: Difficulty;
  xp: number;
  estimatedMinutes: number;
  levelBadge?: string; // e.g. "PG Level 1", "PG Level 2", "PG Level 3", "PG Level 4", "gRPC", "Proto3"
  tags: string[];
  kind: TaskKind;
  enableRaceFlag?: boolean;
  scenario: string;
  requirements: string[];
  /** Main editable file + optional read-only reference files (SQL schema, proto, test preview) */
  entryFile: string;
  language: EditorLanguage;
  starterCode: string;
  referenceFiles?: TaskFile[];
  /** Hidden Go test code (for kind === 'go-test') */
  goTestCode?: string;
  /** Optional extra Go support file written to temp dir during go test (e.g., mock SQL driver) */
  goSupportCode?: string;
  /** Optional static rules (for proto-check / yaml-check, or extra anti-pattern guardrails on go-test) */
  staticChecks?: StaticCheckRule[];
  hints: TaskHint[];
  solutionCode: string;
  solutionExplanation: string;
}

export interface CourseModule {
  slug: string;
  order: number;
  title: string;
  shortTitle: string;
  subtitle: string;
  description: string;
  accent: "cyan" | "blue" | "emerald" | "amber" | "violet";
  icon: "cpu" | "database" | "globe" | "file-code" | "zap";
  estimatedHours: string;
  skills: string[];
  theory: TheoryBlock[];
}

export interface EditorDiagnostic {
  file: string;
  line: number;
  column: number;
  severity: "error" | "warning";
  message: string;
}

export interface TestCaseResult {
  name: string;
  passed: boolean;
  duration?: string;
  output?: string;
}

export interface RunResult {
  ok: boolean;
  passedAll: boolean;
  mode: "go-test" | "proto-check" | "yaml-check" | "sandbox";
  durationMs: number;
  tests: TestCaseResult[];
  stdout: string;
  stderr: string;
  diagnostics: EditorDiagnostic[];
  raceWarning?: boolean;
}
