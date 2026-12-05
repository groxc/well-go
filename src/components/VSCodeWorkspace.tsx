"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Editor, { type BeforeMount, type OnMount } from "@monaco-editor/react";
import type * as Monaco from "monaco-editor";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  FileCode2,
  Flame,
  Loader2,
  Lock,
  Map as MapIcon,
  Play,
  RotateCcw,
  Sparkles,
  Table2,
  Terminal,
  Wand2,
  XCircle,
} from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import type { EditorLanguage, RunResult, TaskFile } from "@/types/course";

interface VSCodeWorkspaceProps {
  entryFile: string;
  language: EditorLanguage;
  code: string;
  onChange: (next: string) => void;
  onReset: () => void;
  onRun: (enableRace: boolean) => Promise<void>;
  running: boolean;
  result: RunResult | null;
  referenceFiles?: TaskFile[];
  defaultRace?: boolean;
  allowRaceToggle?: boolean;
  runLabel?: string;
}

const registerProtobufAndThemes: BeforeMount = (monaco) => {
  if (!monaco.languages.getLanguages().some((l: { id: string }) => l.id === "protobuf")) {
    monaco.languages.register({ id: "protobuf" });
    monaco.languages.setMonarchTokensProvider("protobuf", {
      keywords: [
        "syntax",
        "package",
        "import",
        "option",
        "message",
        "enum",
        "service",
        "rpc",
        "returns",
        "stream",
        "oneof",
        "reserved",
        "repeated",
        "optional",
        "map",
        "to",
        "true",
        "false",
      ],
      typeKeywords: [
        "double",
        "float",
        "int32",
        "int64",
        "uint32",
        "uint64",
        "sint32",
        "sint64",
        "fixed32",
        "fixed64",
        "sfixed32",
        "sfixed64",
        "bool",
        "string",
        "bytes",
      ],
      tokenizer: {
        root: [
          [/\/\/.*$/, "comment"],
          [/\/\*/, "comment", "@comment"],
          [/"([^"\\]|\\.)*"/, "string"],
          [
            /[a-zA-Z_][\w.]*/,
            {
              cases: {
                "@keywords": "keyword",
                "@typeKeywords": "type",
                "[A-Z][\\w]*": "type.identifier",
                "@default": "identifier",
              },
            },
          ],
          [/\d+/, "number"],
          [/[{}()\[\]<>]/, "@brackets"],
          [/[;=,]/, "delimiter"],
        ],
        comment: [
          [/[^\/*]+/, "comment"],
          [/\*\//, "comment", "@pop"],
          [/[\/*]/, "comment"],
        ],
      },
    });
  }

  // Calm Gruvbox-Material / Everforest warm dark theme
  monaco.editor.defineTheme("goforge-warm-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "comment", foreground: "7c766c", fontStyle: "italic" },
      { token: "keyword", foreground: "d4976a" },
      { token: "type", foreground: "8ab0c9" },
      { token: "type.identifier", foreground: "c9b17e" },
      { token: "string", foreground: "9ab89d" },
      { token: "number", foreground: "c49eb8" },
      { token: "identifier", foreground: "e4dfd6" },
    ],
    colors: {
      "editor.background": "#151412",
      "editor.foreground": "#e4dfd6",
      "editorLineNumber.foreground": "#5d5850",
      "editorLineNumber.activeForeground": "#b5aea2",
      "editor.lineHighlightBackground": "#1f1d1a",
      "editor.selectionBackground": "#d19a662e",
      "editorCursor.foreground": "#d19a66",
      "editorIndentGuide.background1": "#292723",
      "editorIndentGuide.activeBackground1": "#3f3b35",
      "minimap.background": "#131210",
    },
  });

  // Soft wine-graphite dark theme for Next.js crimson mode
  monaco.editor.defineTheme("goforge-crimson-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "comment", foreground: "87747a", fontStyle: "italic" },
      { token: "keyword", foreground: "d98b8e" },
      { token: "type", foreground: "9ab8cf" },
      { token: "type.identifier", foreground: "d9b48f" },
      { token: "string", foreground: "9bc0a5" },
      { token: "number", foreground: "caa3c4" },
      { token: "identifier", foreground: "eee6e8" },
    ],
    colors: {
      "editor.background": "#151012",
      "editor.foreground": "#eee6e8",
      "editorLineNumber.foreground": "#69555c",
      "editorLineNumber.activeForeground": "#c4b0b6",
      "editor.lineHighlightBackground": "#21191c",
      "editor.selectionBackground": "#d6828530",
      "editorCursor.foreground": "#d68285",
      "editorIndentGuide.background1": "#2e2226",
      "editorIndentGuide.activeBackground1": "#47353c",
      "minimap.background": "#130e10",
    },
  });

  // Calm book-paper light theme
  monaco.editor.defineTheme("goforge-paper-light", {
    base: "vs",
    inherit: true,
    rules: [
      { token: "comment", foreground: "8c8578", fontStyle: "italic" },
      { token: "keyword", foreground: "9c5228" },
      { token: "type", foreground: "335f7d" },
      { token: "type.identifier", foreground: "7a5b29" },
      { token: "string", foreground: "3a6b4c" },
      { token: "number", foreground: "755180" },
      { token: "identifier", foreground: "2b2823" },
    ],
    colors: {
      "editor.background": "#f7f4ed",
      "editor.foreground": "#2b2823",
      "editorLineNumber.foreground": "#a69e90",
      "editorLineNumber.activeForeground": "#544e44",
      "editor.lineHighlightBackground": "#eee9de",
      "editor.selectionBackground": "#a6633226",
      "editorCursor.foreground": "#a66332",
      "editorIndentGuide.background1": "#e5dfd3",
      "editorIndentGuide.activeBackground1": "#cfc6b6",
      "minimap.background": "#f2eee5",
    },
  });
};

export function VSCodeWorkspace({
  entryFile,
  language,
  code,
  onChange,
  onReset,
  onRun,
  running,
  result,
  referenceFiles = [],
  defaultRace = false,
  allowRaceToggle = true,
  runLabel = "Запустить тесты",
}: VSCodeWorkspaceProps) {
  const { theme } = useTheme();
  const [activeTab, setActiveTab] = useState<string>(entryFile);
  const [enableRace, setEnableRace] = useState<boolean>(defaultRace);
  const [showMinimap, setShowMinimap] = useState<boolean>(false);
  const [fontSize, setFontSize] = useState<number>(14);
  const [formatting, setFormatting] = useState<boolean>(false);
  const [formatError, setFormatError] = useState<string | null>(null);
  const [cursorPos, setCursorPos] = useState<{ line: number; col: number }>({ line: 1, col: 1 });
  const [panelTab, setPanelTab] = useState<"tests" | "table" | "terminal" | "problems">("tests");
  const [panelExpanded, setPanelExpanded] = useState<boolean>(true);

  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof Monaco | null>(null);
  const runCallbackRef = useRef<() => void>(() => {});

  useEffect(() => {
    setActiveTab(entryFile);
    setEnableRace(defaultRace);
    setFormatError(null);
  }, [entryFile, defaultRace]);

  const allTabs = useMemo<TaskFile[]>(() => {
    return [
      { name: entryFile, language, content: code, readOnly: false },
      ...referenceFiles,
    ];
  }, [entryFile, language, code, referenceFiles]);

  const currentFile = allTabs.find((f) => f.name === activeTab) ?? allTabs[0];

  useEffect(() => {
    runCallbackRef.current = () => {
      if (!running) {
        void onRun(enableRace);
      }
    };
  }, [onRun, enableRace, running]);

  useEffect(() => {
    if (!result) return;
    setPanelExpanded(true);
    if (result.diagnostics.length > 0 && result.tests.length === 0) {
      setPanelTab("problems");
    } else if (result.mode === "sql-sandbox" && result.sqlTable) {
      setPanelTab("table");
    } else if (result.tests.length > 0) {
      setPanelTab("tests");
    } else if (result.sqlTable) {
      setPanelTab("table");
    } else {
      setPanelTab("terminal");
    }
  }, [result]);

  useEffect(() => {
    const monaco = monacoRef.current;
    const editor = editorRef.current;
    if (!monaco || !editor) return;
    const model = editor.getModel();
    if (!model) return;

    if (currentFile.readOnly || !result) {
      monaco.editor.setModelMarkers(model, "goforge", []);
      return;
    }

    const markers: Monaco.editor.IMarkerData[] = result.diagnostics.map((d) => ({
      severity:
        d.severity === "warning"
          ? monaco.MarkerSeverity.Warning
          : monaco.MarkerSeverity.Error,
      message: d.message,
      startLineNumber: Math.max(1, d.line),
      startColumn: Math.max(1, d.column),
      endLineNumber: Math.max(1, d.line),
      endColumn: Math.max(2, d.column + 12),
    }));
    monaco.editor.setModelMarkers(model, "goforge", markers);
  }, [result, currentFile.readOnly, activeTab]);

  const handleMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;

    editor.onDidChangeCursorPosition((e) => {
      setCursorPos({ line: e.position.lineNumber, col: e.position.column });
    });

    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      runCallbackRef.current();
    });
  };

  const handleFormat = useCallback(async () => {
    if (language !== "go" || currentFile.readOnly) return;
    setFormatting(true);
    setFormatError(null);
    try {
      const res = await fetch("/api/go/format", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = (await res.json()) as { ok: boolean; formatted?: string; error?: string };
      if (data.ok && typeof data.formatted === "string") {
        onChange(data.formatted);
      } else {
        setFormatError(data.error || "Ошибка gofmt");
      }
    } catch {
      setFormatError("Не удалось вызвать gofmt");
    } finally {
      setFormatting(false);
    }
  }, [code, language, currentFile.readOnly, onChange]);

  const jumpToDiagnostic = (line: number, col: number) => {
    setActiveTab(entryFile);
    setTimeout(() => {
      const ed = editorRef.current;
      if (!ed) return;
      ed.revealLineInCenter(line);
      ed.setPosition({ lineNumber: line, column: Math.max(1, col) });
      ed.focus();
    }, 30);
  };

  const passedCount = result?.tests.filter((t) => t.passed).length ?? 0;
  const totalCount = result?.tests.length ?? 0;

  const statusBarCls = !result
    ? "bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-t border-[var(--border-subtle)]"
    : result.passedAll
      ? "bg-[var(--accent-success-soft)] text-[var(--accent-success)] border-t border-[var(--accent-success-border)]"
      : "bg-[var(--accent-danger-soft)] text-[var(--accent-danger)] border-t border-[var(--accent-danger-border)]";

  return (
    <div className="flex h-full min-h-[600px] flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-code)] shadow-sm">
      {/* Top File Tabs & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
        <div className="flex items-center gap-1 overflow-x-auto">
          {allTabs.map((tab) => {
            const isActive = tab.name === currentFile.name;
            return (
              <button
                key={tab.name}
                type="button"
                onClick={() => setActiveTab(tab.name)}
                className={`flex items-center gap-1.5 rounded-t-md border-b-2 px-3 py-1.5 font-mono text-xs transition-colors ${
                  isActive
                    ? "border-[var(--accent-primary)] bg-[var(--bg-code)] text-[var(--text-primary)]"
                    : "border-transparent text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                }`}
              >
                <FileCode2
                  className="h-3.5 w-3.5"
                  style={{
                    color:
                      tab.language === "go"
                        ? "var(--accent-go)"
                        : tab.language === "typescript"
                          ? "var(--accent-crimson)"
                          : tab.language === "protobuf"
                            ? "var(--accent-primary)"
                            : "var(--accent-success)",
                  }}
                />
                <span>{tab.name}</span>
                {tab.readOnly && <Lock className="h-3 w-3 text-[var(--text-muted)]" />}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {language === "go" && allowRaceToggle && (
            <button
              type="button"
              onClick={() => setEnableRace((v) => !v)}
              title="Включить Go Race Detector (-race)"
              className={`flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
                enableRace
                  ? "border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Flame className="h-3 w-3" />
              -race
            </button>
          )}

          {language === "go" && (
            <button
              type="button"
              onClick={handleFormat}
              disabled={formatting || currentFile.readOnly}
              title="Отформатировать код через gofmt"
              className="flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-1 text-xs text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:opacity-40"
            >
              {formatting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Wand2 className="h-3.5 w-3.5 text-[var(--accent-go)]" />
              )}
              <span className="hidden sm:inline">gofmt</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowMinimap((m) => !m)}
            title="Переключить Minimap"
            className={`rounded-md border p-1.5 text-xs transition-colors ${
              showMinimap
                ? "border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" />
          </button>

          <div className="hidden items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] sm:flex">
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.max(11, s - 1))}
              className="px-1.5 py-1 font-mono text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              title="Уменьшить шрифт"
            >
              A-
            </button>
            <span className="border-x border-[var(--border-subtle)] px-1.5 font-mono text-[11px] text-[var(--text-secondary)]">
              {fontSize}
            </span>
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.min(20, s + 1))}
              className="px-1.5 py-1 font-mono text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              title="Увеличить шрифт"
            >
              A+
            </button>
          </div>

          <button
            type="button"
            onClick={onReset}
            title="Сбросить код к исходному шаблону"
            className="flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-1 text-xs text-[var(--text-muted)] transition-colors hover:border-[var(--accent-danger-border)] hover:text-[var(--accent-danger)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => void onRun(enableRace)}
            disabled={running}
            className="flex items-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-3.5 py-1.5 text-xs font-semibold text-[#181613] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:opacity-60"
            style={{ color: theme === "light" ? "#fbf9f5" : "#181613" }}
          >
            {running ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current" />
            )}
            <span>{running ? "Компиляция..." : runLabel}</span>
            <kbd className="hidden rounded bg-black/15 px-1 py-0.5 font-mono text-[10px] font-bold sm:inline">
              Ctrl↵
            </kbd>
          </button>
        </div>
      </div>

      {formatError && (
        <div className="flex items-center justify-between border-b border-[var(--accent-danger-border)] bg-[var(--accent-danger-soft)] px-3 py-1.5 font-mono text-xs text-[var(--accent-danger)]">
          <span className="truncate">gofmt: {formatError}</span>
          <button
            type="button"
            onClick={() => setFormatError(null)}
            className="ml-2 opacity-80 hover:opacity-100"
          >
            ✕
          </button>
        </div>
      )}

      {/* Monaco Editor Surface */}
      <div className="relative min-h-[300px] flex-1">
        {currentFile.readOnly && (
          <div className="pointer-events-none absolute top-2 right-6 z-10 flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2.5 py-0.5 text-[11px] text-[var(--text-muted)]">
            <Lock className="h-3 w-3" />
            Только чтение
          </div>
        )}
        <Editor
          height="100%"
          path={currentFile.name}
          language={currentFile.language}
          value={currentFile.content}
          theme={
            theme === "light"
              ? "goforge-paper-light"
              : theme === "crimson"
                ? "goforge-crimson-dark"
                : "goforge-warm-dark"
          }
          beforeMount={registerProtobufAndThemes}
          onMount={handleMount}
          onChange={(val) => {
            if (!currentFile.readOnly && val !== undefined) {
              onChange(val);
            }
          }}
          loading={
            <div className="flex h-full items-center justify-center gap-2 bg-[var(--bg-code)] text-sm text-[var(--text-muted)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
              Загрузка редактора...
            </div>
          }
          options={{
            readOnly: currentFile.readOnly,
            fontSize,
            fontFamily: "var(--font-jetbrains-mono), JetBrains Mono, Fira Code, monospace",
            fontLigatures: true,
            minimap: { enabled: showMinimap },
            scrollBeyondLastLine: false,
            smoothScrolling: true,
            cursorBlinking: "smooth",
            cursorSmoothCaretAnimation: "on",
            bracketPairColorization: { enabled: true },
            tabSize: 4,
            insertSpaces: language !== "go",
            automaticLayout: true,
            padding: { top: 14, bottom: 14 },
            renderLineHighlight: "line",
            wordWrap: "off",
          }}
        />
      </div>

      {/* Bottom Output Panel */}
      <div className="flex flex-col border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setPanelTab("tests");
                setPanelExpanded(true);
              }}
              className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                panelTab === "tests"
                  ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              Тесты
              {result && totalCount > 0 && (
                <span
                  className={`rounded-full px-1.5 font-mono text-[10px] ${
                    result.passedAll
                      ? "bg-[var(--accent-success-soft)] text-[var(--accent-success)]"
                      : "bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]"
                  }`}
                >
                  {passedCount}/{totalCount}
                </span>
              )}
            </button>

            {result?.sqlTable && (
              <button
                type="button"
                onClick={() => {
                  setPanelTab("table");
                  setPanelExpanded(true);
                }}
                className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  panelTab === "table"
                    ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Table2 className="h-3.5 w-3.5 text-[var(--accent-go)]" />
                Результат SQL
                <span className="rounded-full bg-[var(--accent-go-soft)] px-1.5 font-mono text-[10px] text-[var(--accent-go)]">
                  {result.sqlTable.rows.length}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setPanelTab("terminal");
                setPanelExpanded(true);
              }}
              className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                panelTab === "terminal"
                  ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Terminal className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              Терминал
            </button>

            <button
              type="button"
              onClick={() => {
                setPanelTab("problems");
                setPanelExpanded(true);
              }}
              className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                panelTab === "problems"
                  ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <AlertCircle className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              Проблемы
              {result && result.diagnostics.length > 0 && (
                <span className="rounded-full bg-[var(--accent-danger-soft)] px-1.5 font-mono text-[10px] text-[var(--accent-danger)]">
                  {result.diagnostics.length}
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-2">
            {result && (
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                {result.durationMs}ms
              </span>
            )}
            <button
              type="button"
              onClick={() => setPanelExpanded((v) => !v)}
              className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              title={panelExpanded ? "Свернуть панель" : "Развернуть панель"}
            >
              {panelExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {panelExpanded && (
          <div className="h-52 overflow-y-auto p-3 font-mono text-xs">
            {!result && !running && (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-[var(--text-muted)]">
                <Code2 className="h-6 w-6 opacity-60" />
                <p>
                  Нажми <span className="font-semibold text-[var(--accent-primary)]">«{runLabel}»</span> или{" "}
                  <kbd className="rounded border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[var(--text-secondary)]">
                    Ctrl + Enter
                  </kbd>{" "}
                  чтобы скомпилировать и прогнать тесты.
                </p>
              </div>
            )}

            {running && (
              <div className="flex h-full items-center justify-center gap-2 text-[var(--accent-primary)]">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>
                  {language === "go"
                    ? `Выполняется go test -v${enableRace ? " -race" : ""} ./...`
                    : language === "sql"
                      ? "Выполняется SQL-запрос в локальной БД..."
                      : language === "typescript"
                        ? "Запускается bun test (TypeScript + Zod)..."
                        : "Валидация контракта..."}
                </span>
              </div>
            )}

            {result && !running && panelTab === "table" && result.sqlTable && (
              <div className="space-y-3">
                {result.sqlTable.columns.length === 0 ? (
                  <div className="text-[var(--text-muted)]">Запрос выполнен (0 строк возвращено).</div>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)]">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                        <tr>
                          {result.sqlTable.columns.map((col) => (
                            <th
                              key={col}
                              className="border-b border-[var(--border-subtle)] px-3 py-1.5 font-semibold"
                            >
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)] bg-[var(--bg-surface)]">
                        {result.sqlTable.rows.map((row, rIdx) => (
                          <tr key={rIdx} className="hover:bg-[var(--bg-elevated)]/50">
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="px-3 py-1.5 text-[var(--text-primary)]">
                                {cell === null ? (
                                  <span className="italic text-[var(--text-muted)]">NULL</span>
                                ) : (
                                  String(cell)
                                )}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {result.sqlTable.explainPlan && result.sqlTable.explainPlan.length > 0 && (
                  <div className="rounded-lg border border-[var(--accent-go-border)] bg-[var(--accent-go-soft)] p-2.5">
                    <div className="mb-1 text-[11px] font-bold text-[var(--accent-go)] uppercase">
                      EXPLAIN QUERY PLAN
                    </div>
                    {result.sqlTable.explainPlan.map((line, i) => (
                      <div key={i} className="text-[11px] text-[var(--text-primary)]">
                        {line}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {result && !running && panelTab === "tests" && (
              <div className="space-y-2">
                {result.raceWarning && (
                  <div className="rounded-lg border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] p-2.5 text-[var(--accent-primary)]">
                    Обнаружен DATA RACE (`go test -race`). Защити общие структуры мьютексом или каналами.
                  </div>
                )}

                {result.tests.length === 0 ? (
                  <div className="space-y-2">
                    {result.diagnostics.length > 0 ? (
                      <div className="rounded-lg border border-[var(--accent-danger-border)] bg-[var(--accent-danger-soft)] p-3 text-[var(--accent-danger)]">
                        <p className="mb-1.5 font-semibold">Ошибка компиляции — тесты не запустились:</p>
                        {result.diagnostics.map((d, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => jumpToDiagnostic(d.line, d.column)}
                            className="block w-full rounded px-1.5 py-0.5 text-left hover:bg-black/10"
                          >
                            {d.file}:{d.line}:{d.column} — {d.message}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <pre className="whitespace-pre-wrap text-[var(--text-secondary)]">
                        {result.stdout || result.stderr || "(пустой вывод)"}
                      </pre>
                    )}
                  </div>
                ) : (
                  result.tests.map((t, i) => (
                    <div
                      key={`${t.name}-${i}`}
                      className={`rounded-lg border p-2.5 ${
                        t.passed
                          ? "border-[var(--accent-success-border)] bg-[var(--accent-success-soft)]"
                          : "border-[var(--accent-danger-border)] bg-[var(--accent-danger-soft)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {t.passed ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent-success)]" />
                          ) : (
                            <XCircle className="h-4 w-4 shrink-0 text-[var(--accent-danger)]" />
                          )}
                          <span
                            className={
                              t.passed
                                ? "text-[var(--text-primary)]"
                                : "font-semibold text-[var(--accent-danger)]"
                            }
                          >
                            {t.name}
                          </span>
                        </div>
                        {t.duration && (
                          <span className="text-[11px] text-[var(--text-muted)]">{t.duration}</span>
                        )}
                      </div>
                      {t.output && (
                        <pre
                          className={`mt-1.5 whitespace-pre-wrap pl-6 text-[11px] ${
                            t.passed ? "text-[var(--text-secondary)]" : "text-[var(--accent-danger)]"
                          }`}
                        >
                          {t.output}
                        </pre>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {result && !running && panelTab === "terminal" && (
              <div className="space-y-2">
                {result.stderr && (
                  <pre className="whitespace-pre-wrap text-[var(--accent-danger)]">{result.stderr}</pre>
                )}
                {result.stdout && (
                  <pre className="whitespace-pre-wrap text-[var(--text-primary)]">{result.stdout}</pre>
                )}
                {!result.stdout && !result.stderr && (
                  <span className="text-[var(--text-muted)]">Нет вывода в stdout/stderr.</span>
                )}
              </div>
            )}

            {result && !running && panelTab === "problems" && (
              <div className="space-y-1.5">
                {result.diagnostics.length === 0 ? (
                  <div className="flex items-center gap-2 text-[var(--accent-success)]">
                    <CheckCircle2 className="h-4 w-4" />
                    Ошибок компиляции и синтаксиса нет!
                  </div>
                ) : (
                  result.diagnostics.map((d, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => jumpToDiagnostic(d.line, d.column)}
                      className="flex w-full items-start gap-2 rounded-md border border-[var(--accent-danger-border)] bg-[var(--accent-danger-soft)] p-2 text-left transition-colors hover:brightness-105"
                    >
                      <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-danger)]" />
                      <div>
                        <div className="text-[var(--text-primary)]">{d.message}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {d.file} [Ln {d.line}, Col {d.column}] — нажми для перехода
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Status Bar */}
      <div className={`flex items-center justify-between px-3 py-1 font-mono text-[11px] ${statusBarCls}`}>
        <div className="flex items-center gap-3">
          <span className="font-semibold">
            {!result
              ? "● READY"
              : result.passedAll
                ? "✓ ALL TESTS PASSED"
                : "✕ CHECK FAILED"}
          </span>
          {enableRace && language === "go" && (
            <span className="hidden rounded border border-current/25 px-1.5 sm:inline">
              RACE ON
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 opacity-85">
          <span>
            Ln {cursorPos.line}, Col {cursorPos.col}
          </span>
          <span className="hidden sm:inline">UTF-8</span>
          <span className="uppercase">
            {language === "go"
              ? "Go 1.26"
              : language === "typescript"
                ? "TypeScript"
                : language === "protobuf"
                  ? "Proto3"
                  : language}
          </span>
        </div>
      </div>
    </div>
  );
}
