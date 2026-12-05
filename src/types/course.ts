export type CourseId = "go-backend" | "sql-for-go" | "nextjs-go";

export type Difficulty =
  | "student"
  | "junior"
  | "junior-plus"
  | "middle"
  | "middle-plus"
  | "senior"
  | "staff";

export type TaskKind = "go-test" | "proto-check" | "yaml-check" | "sql-exec" | "ts-test";

export type EditorLanguage = "go" | "protobuf" | "sql" | "yaml" | "typescript";

export interface TheoryBlock {
  id: string;
  title: string;
  badge?: string;
  levelTag?: string;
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
  mustMatch?: string[];
  anyMatch?: string[];
  mustNotMatch?: string[];
  failureHint: string;
}

export interface SqlDdlAssertion {
  name: string;
  sql: string;
  expectSuccess: boolean;
  failureHint: string;
}

export interface SqlTaskConfig {
  mode: "query" | "ddl-test" | "index-test";
  schemaSql: string;
  seedSql?: string;
  /** For mode === 'query': whether row ordering must match exactly */
  orderMatters?: boolean;
  /** Optional post-query verification SQL (e.g. inspect table state after UPDATE/UPSERT) */
  verifyStateSql?: string;
  /** For mode === 'ddl-test': live assertions testing CHECK / UNIQUE / FK constraints */
  ddlAssertions?: SqlDdlAssertion[];
  /** For mode === 'index-test' or 'query': query to inspect via EXPLAIN QUERY PLAN */
  explainTargetSql?: string;
  explainMustMatch?: string[];
  explainMustNotMatch?: string[];
}

export interface CourseTask {
  id: string;
  courseId?: CourseId;
  moduleSlug: string;
  order: number;
  title: string;
  subtitle: string;
  difficulty: Difficulty;
  xp: number;
  estimatedMinutes: number;
  levelBadge?: string;
  tags: string[];
  kind: TaskKind;
  enableRaceFlag?: boolean;
  scenario: string;
  requirements: string[];
  entryFile: string;
  language: EditorLanguage;
  starterCode: string;
  referenceFiles?: TaskFile[];
  goTestCode?: string;
  goSupportCode?: string;
  tsTestCode?: string;
  sqlConfig?: SqlTaskConfig;
  staticChecks?: StaticCheckRule[];
  hints: TaskHint[];
  solutionCode: string;
  solutionExplanation: string;
}

export interface CourseModule {
  slug: string;
  courseId?: CourseId;
  order: number;
  title: string;
  shortTitle: string;
  subtitle: string;
  description: string;
  accent: "cyan" | "blue" | "emerald" | "amber" | "violet" | "crimson";
  icon: "cpu" | "database" | "globe" | "file-code" | "zap" | "table" | "layers";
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

export interface SqlTableResult {
  columns: string[];
  rows: (string | number | boolean | null)[][];
  explainPlan?: string[];
}

export interface RunResult {
  ok: boolean;
  passedAll: boolean;
  mode: "go-test" | "proto-check" | "yaml-check" | "sql-exec" | "ts-test" | "sandbox" | "sql-sandbox" | "ts-sandbox";
  durationMs: number;
  tests: TestCaseResult[];
  stdout: string;
  stderr: string;
  diagnostics: EditorDiagnostic[];
  raceWarning?: boolean;
  sqlTable?: SqlTableResult;
}
