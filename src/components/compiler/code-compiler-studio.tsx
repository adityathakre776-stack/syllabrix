"use client";

import React, { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  Bot,
  Bug,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Copy,
  Loader2,
  Lock,
  Play,
  Plus,
  RotateCcw,
  Terminal,
  Trash2,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  type CompilerTestCaseSpec,
  type StudioLanguage,
  inferStudioLanguage,
} from "@/lib/compiler/languages";
import { RichAiResponse } from "@/components/ai/rich-ai-response";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export { type StudioLanguage, inferStudioLanguage };

interface DiagnosticItem {
  line: number | null;
  column: number | null;
  severity: "error" | "warning" | "note";
  message: string;
}

interface TestCaseInput {
  id: string;
  name: string;
  stdin: string;
  expectedOutput: string;
}

interface TestCaseOutcome {
  name: string;
  passed: boolean;
  actualOutput: string;
  expectedOutput: string;
  error: string;
  executionTimeMs?: number;
}

interface ExecuteResponse {
  ok: boolean;
  language: StudioLanguage;
  compilerName: string;
  status: "success" | "compile_error" | "runtime_error" | "timeout" | "service_error";
  exitCode: number;
  stdout: string;
  stderr: string;
  compilerOutput: string;
  compilerError: string;
  diagnostics: DiagnosticItem[];
  executionTimeMs: number;
  testCaseResults?: TestCaseOutcome[];
  error?: string;
}

const LANGUAGE_META: Record<
  StudioLanguage,
  { label: string; badge: string; template: string }
> = {
  c: {
    label: "C (GCC 13.2)",
    badge: "C17",
    template: `#include <stdio.h>

int main(void) {
    int rows = 5;
    for (int i = 1; i <= rows; i++) {
        for (int j = 1; j <= i; j++) {
            printf("* ");
        }
        printf("\\n");
    }
    return 0;
}`,
  },
  cpp: {
    label: "C++ (G++ 20)",
    badge: "C++20",
    template: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    vector<int> nums = {10, 20, 30, 40, 50};
    int sum = 0;
    for (int x : nums) sum += x;
    cout << "Sum = " << sum << ", Avg = " << (sum / (double)nums.size()) << "\\n";
    return 0;
}`,
  },
  python: {
    label: "Python 3",
    badge: "PY3",
    template: `def solve():
    for i in range(1, 6):
        print(" ".join(str(i) for _ in range(i)))

if __name__ == "__main__":
    solve()
`,
  },
  javascript: {
    label: "JavaScript (Node 20)",
    badge: "JS",
    template: `const nums = [2, 4, 6, 8, 10];
const sum = nums.reduce((a, b) => a + b, 0);
console.log({ count: nums.length, sum, avg: sum / nums.length });
`,
  },
  java: {
    label: "Java (OpenJDK 22)",
    badge: "JAVA",
    template: `import java.util.*;

class Main {
    public static void main(String[] args) {
        System.out.println("SYLLABRIX Real-Time Java Compiler");
    }
}`,
  },
  sql: {
    label: "SQL (SQLite 3.46)",
    badge: "SQL",
    template: `CREATE TABLE students (id INTEGER PRIMARY KEY, name TEXT, score INTEGER);
INSERT INTO students VALUES (1, 'Aarav', 94), (2, 'Meera', 88), (3, 'Rohan', 79);

SELECT name, score FROM students WHERE score >= 85 ORDER BY score DESC;`,
  },
};

interface CodeCompilerStudioProps {
  value?: string;
  onChange?: (nextCode: string) => void;
  initialCode?: string;
  initialLanguage?: StudioLanguage;
  lockedLanguage?: StudioLanguage | null;
  initialStdin?: string;
  initialExpectedOutput?: string;
  initialTestCases?: CompilerTestCaseSpec[];
  allowAiDebug?: boolean;
  onUseCode?: (code: string, language: StudioLanguage) => void;
  useCodeLabel?: string;
  compact?: boolean;
}

export function CodeCompilerStudio({
  value,
  onChange,
  initialCode,
  initialLanguage = "c",
  lockedLanguage = null,
  initialStdin = "",
  initialExpectedOutput,
  initialTestCases,
  allowAiDebug = true,
  onUseCode,
  useCodeLabel = "Insert Tested Code",
  compact = false,
}: CodeCompilerStudioProps) {
  const effectiveDefaultLang = lockedLanguage || initialLanguage;
  const [selectedLang, setSelectedLang] = useState<StudioLanguage>(effectiveDefaultLang);
  const language: StudioLanguage = lockedLanguage || selectedLang;
  const setLanguage = setSelectedLang;

  const [internalCode, setInternalCode] = useState<string>(
    initialCode !== undefined ? initialCode : LANGUAGE_META[effectiveDefaultLang].template
  );
  const [stdinText, setStdinText] = useState<string>(
    initialStdin || initialTestCases?.[0]?.stdin || ""
  );
  const [activeTab, setActiveTab] = useState<"output" | "stdin" | "tests" | "debug">("output");

  const [testCases, setTestCases] = useState<TestCaseInput[]>(() => {
    if (initialTestCases && initialTestCases.length > 0) {
      return initialTestCases.map((tc, i) => ({
        id: `tc-init-${i}`,
        name: tc.name || `Case ${i + 1}`,
        stdin: tc.stdin ?? "",
        expectedOutput: tc.expectedOutput ?? "",
      }));
    }
    if (initialExpectedOutput) {
      return [
        {
          id: "tc-1",
          name: "Sample Case 1",
          stdin: initialStdin,
          expectedOutput: initialExpectedOutput,
        },
      ];
    }
    return [];
  });

  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<ExecuteResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const [highlightLine, setHighlightLine] = useState<number | null>(null);

  const [aiDebugLoading, setAiDebugLoading] = useState(false);
  const [aiDebugOutput, setAiDebugOutput] = useState<string | null>(null);

  const editorRef = useRef<HTMLTextAreaElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  const isControlled = value !== undefined;
  const code = isControlled ? value : internalCode;

  function setCodeValue(next: string) {
    if (!isControlled) setInternalCode(next);
    if (onChange) onChange(next);
  }

  function handleLanguageSwitch(nextLang: StudioLanguage) {
    setLanguage(nextLang);
    // Replace code with starter only if empty or untouched default template
    const currentTrim = code.trim();
    const isDefault =
      !currentTrim ||
      Object.values(LANGUAGE_META).some((m) => m.template.trim() === currentTrim);
    if (isDefault) {
      setCodeValue(LANGUAGE_META[nextLang].template);
    }
    setResult(null);
    setAiDebugOutput(null);
    setHighlightLine(null);
  }

  const lineNumbers = useMemo(() => {
    const count = Math.max(12, code.split(/\r?\n/).length);
    return Array.from({ length: count }, (_, idx) => idx + 1);
  }, [code]);

  const diagByLine = useMemo(() => {
    const map = new Map<number, DiagnosticItem>();
    for (const d of result?.diagnostics ?? []) {
      if (d.line && !map.has(d.line)) {
        map.set(d.line, d);
      }
    }
    return map;
  }, [result]);

  async function runCompilation(withTests = false) {
    if (!code.trim()) {
      toast.error("Write or paste code before running.");
      return;
    }
    setRunning(true);
    setAiDebugOutput(null);
    setHighlightLine(null);

    try {
      const res = await fetch("/api/code/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language,
          code,
          stdin: stdinText,
          ...(withTests && testCases.length > 0
            ? {
                testCases: testCases.map((t) => ({
                  name: t.name,
                  stdin: t.stdin,
                  expectedOutput: t.expectedOutput,
                })),
              }
            : {}),
        }),
      });
      const data = (await res.json()) as ExecuteResponse;
      if (!res.ok && data.error) {
        toast.error(data.error);
        return;
      }
      setResult(data);
      if (withTests && data.testCaseResults) {
        setActiveTab("tests");
      } else {
        setActiveTab("output");
      }
      if (data.diagnostics?.[0]?.line) {
        setHighlightLine(data.diagnostics[0].line);
      }
    } catch {
      toast.error("Compiler service request failed.");
    } finally {
      setRunning(false);
    }
  }

  async function requestAiDebug() {
    if (!allowAiDebug || !code.trim()) return;
    setAiDebugLoading(true);
    setActiveTab("debug");
    try {
      const res = await fetch("/api/code/debug", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language,
          code,
          stdin: stdinText,
          compilerError: result?.compilerError || "",
          stderr: result?.stderr || "",
          stdout: result?.stdout || "",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "AI debugger unavailable.");
        return;
      }
      setAiDebugOutput(data.explanation || "");
    } catch {
      toast.error("Could not connect to AI debugger.");
    } finally {
      setAiDebugLoading(false);
    }
  }

  function jumpToLine(lineNum: number) {
    setHighlightLine(lineNum);
    const el = editorRef.current;
    if (!el) return;
    const lines = code.split(/\r?\n/);
    let offset = 0;
    for (let i = 0; i < Math.min(lineNum - 1, lines.length); i++) {
      offset += lines[i].length + 1;
    }
    el.focus();
    el.setSelectionRange(offset, offset + (lines[lineNum - 1]?.length ?? 0));
  }

  function handleEditorKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      runCompilation(false);
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = `${code.slice(0, start)}    ${code.slice(end)}`;
      setCodeValue(next);
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + 4;
      });
    }
  }

  const editorHeightClass = compact ? "h-64" : "h-80 lg:h-[420px]";

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-700/60 bg-slate-950 text-slate-100 shadow-lg">
      {/* Top IDE Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/95 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
            <Terminal className="size-4" />
            <span className="hidden sm:inline">Live Compiler</span>
          </div>
          {lockedLanguage ? (
            <div className="flex h-8 items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 text-xs font-semibold text-amber-200">
              <Lock className="size-3 text-amber-400" />
              <span>{LANGUAGE_META[lockedLanguage].label} Only</span>
            </div>
          ) : (
            <Select
              value={language}
              onValueChange={(v) => handleLanguageSwitch(v as StudioLanguage)}
            >
              <SelectTrigger className="h-8 w-44 border-slate-700 bg-slate-950 text-xs text-slate-100">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(LANGUAGE_META) as StudioLanguage[]).map((key) => (
                  <SelectItem key={key} value={key}>
                    {LANGUAGE_META[key].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <span className="hidden rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-400 md:inline">
            Ctrl + Enter to Run
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onUseCode ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 border-indigo-500/40 bg-indigo-500/15 text-xs text-indigo-200 hover:bg-indigo-500/25 hover:text-white"
              onClick={() => onUseCode(code, language)}
            >
              <ClipboardPaste className="size-3.5" />
              {useCodeLabel}
            </Button>
          ) : null}

          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 text-xs text-slate-300 hover:bg-slate-800 hover:text-white"
            onClick={() => {
              setCodeValue(LANGUAGE_META[language].template);
              setResult(null);
              setHighlightLine(null);
            }}
            title="Reset to language template"
          >
            <RotateCcw className="size-3.5" />
            Template
          </Button>

          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 text-xs text-slate-300 hover:bg-slate-800 hover:text-white"
            onClick={() => {
              navigator.clipboard.writeText(code);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? (
              <Check className="size-3.5 text-emerald-400" />
            ) : (
              <Copy className="size-3.5" />
            )}
          </Button>

          {testCases.length > 0 ? (
            <Button
              type="button"
              size="sm"
              disabled={running}
              onClick={() => runCompilation(true)}
              className="h-8 border border-cyan-500/40 bg-cyan-600/20 text-xs font-semibold text-cyan-200 hover:bg-cyan-600/35"
            >
              <CheckCircle2 className="size-3.5" />
              Check Tests ({testCases.length})
            </Button>
          ) : null}

          <Button
            type="button"
            size="sm"
            disabled={running}
            onClick={() => runCompilation(false)}
            className="h-8 bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            {running ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Play className="size-3.5 fill-current" />
            )}
            {running ? "Compiling..." : "Compile & Run"}
          </Button>
        </div>
      </div>

      {/* Main Split: Code Editor + Output Console */}
      <div className="grid lg:grid-cols-12">
        {/* Editor Pane with Line Numbers */}
        <div className={cn("relative flex border-b border-slate-800 lg:col-span-7 lg:border-b-0 lg:border-r", editorHeightClass)}>
          <div
            ref={gutterRef}
            className="w-11 shrink-0 select-none overflow-hidden border-r border-slate-800/80 bg-slate-900/60 py-3 text-right font-mono text-[11px] leading-[1.6] text-slate-500"
          >
            {lineNumbers.map((num) => {
              const diag = diagByLine.get(num);
              const isHighlighted = highlightLine === num;
              return (
                <div
                  key={num}
                  title={diag?.message}
                  className={cn(
                    "pr-2.5",
                    diag?.severity === "error"
                      ? "bg-rose-500/25 font-bold text-rose-400"
                      : diag?.severity === "warning"
                        ? "bg-amber-500/20 font-semibold text-amber-300"
                        : isHighlighted
                          ? "bg-indigo-500/25 text-indigo-300"
                          : ""
                  )}
                >
                  {num}
                </div>
              );
            })}
          </div>

          <textarea
            ref={editorRef}
            value={code}
            onChange={(e) => setCodeValue(e.target.value)}
            onKeyDown={handleEditorKeyDown}
            onScroll={(e) => {
              if (gutterRef.current) {
                gutterRef.current.scrollTop = e.currentTarget.scrollTop;
              }
            }}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            placeholder={`Write your ${LANGUAGE_META[language].label} code here...`}
            className="h-full w-full resize-none bg-slate-950 px-3 py-3 font-mono text-[13px] leading-[1.6] text-slate-100 placeholder:text-slate-600 focus:outline-none"
          />
        </div>

        {/* Interactive Console / Debugger / Stdin / Test Cases */}
        <div className={cn("flex flex-col bg-slate-950/90 lg:col-span-5", editorHeightClass)}>
          <div className="flex flex-wrap items-center justify-between gap-1 border-b border-slate-800 bg-slate-900/50 px-2.5 py-1.5 text-[11px]">
            <div className="flex items-center gap-1">
              {(
                [
                  ["output", "Output"],
                  ["stdin", "Input (stdin)"],
                  ["tests", `Tests${testCases.length ? ` (${testCases.length})` : ""}`],
                  [
                    "debug",
                    `Debug${result?.diagnostics.length ? ` (${result.diagnostics.length})` : ""}`,
                  ],
                ] as const
              ).map(([tabKey, tabLabel]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setActiveTab(tabKey)}
                  className={cn(
                    "rounded-md px-2 py-1 font-medium transition-colors cursor-pointer",
                    activeTab === tabKey
                      ? "bg-indigo-600 text-white"
                      : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                  )}
                >
                  {tabLabel}
                </button>
              ))}
            </div>

            {result ? (
              <div className="flex items-center gap-1.5">
                <Badge
                  variant={result.ok ? "success" : "destructive"}
                  className="px-2 py-0 text-[10px]"
                >
                  {result.ok
                    ? "OK"
                    : result.status === "compile_error"
                      ? "Compile Error"
                      : "Runtime Error"}
                </Badge>
                <span className="flex items-center gap-0.5 font-mono text-[10px] text-slate-400">
                  <Clock className="size-3" />
                  {result.executionTimeMs}ms
                </span>
              </div>
            ) : null}
          </div>

          <div className="flex-1 overflow-y-auto p-3 text-xs">
            {activeTab === "output" ? (
              !result ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-slate-500">
                  <Play className="size-7 text-slate-600" />
                  <p>
                    Click <strong className="text-emerald-400">Compile &amp; Run</strong> to execute
                    using real {LANGUAGE_META[language].label}.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>Compiler: {result.compilerName}</span>
                    <span>Exit Code: {result.exitCode}</span>
                  </div>

                  {result.compilerError ? (
                    <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-3">
                      <p className="mb-1 flex items-center gap-1.5 font-semibold text-rose-300">
                        <AlertTriangle className="size-3.5" />
                        Compiler Diagnostics
                      </p>
                      <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-rose-200">
                        {result.compilerError}
                      </pre>
                    </div>
                  ) : null}

                  <div>
                    <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-slate-400">
                      Program Output (stdout)
                    </p>
                    <pre className="min-h-[84px] overflow-x-auto rounded-xl border border-slate-800 bg-slate-900 p-3 font-mono text-xs leading-relaxed text-emerald-300">
                      {result.stdout || (result.ok ? "(program completed with no output)" : "(no stdout)")}
                    </pre>
                  </div>

                  {result.stderr ? (
                    <div>
                      <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-amber-400">
                        Runtime Error Output (stderr)
                      </p>
                      <pre className="overflow-x-auto whitespace-pre-wrap rounded-xl border border-amber-500/30 bg-amber-950/20 p-3 font-mono text-[11px] text-amber-200">
                        {result.stderr}
                      </pre>
                    </div>
                  ) : null}

                  {allowAiDebug && (result.compilerError || result.stderr) ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="violet"
                      onClick={requestAiDebug}
                      disabled={aiDebugLoading}
                      className="w-full text-xs"
                    >
                      {aiDebugLoading ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Bot className="size-3.5" />
                      )}
                      Debug &amp; Explain Error with AI
                    </Button>
                  ) : null}
                </div>
              )
            ) : activeTab === "stdin" ? (
              <div className="space-y-2 h-full flex flex-col">
                <p className="text-[11px] text-slate-400">
                  Standard input passed to <code className="text-cyan-300">scanf / cin / input()</code> during compilation runs:
                </p>
                <Textarea
                  value={stdinText}
                  onChange={(e) => setStdinText(e.target.value)}
                  placeholder={"Example:\n10 20 30 40 50"}
                  className="flex-1 resize-none border-slate-800 bg-slate-900 font-mono text-xs text-slate-100"
                />
              </div>
            ) : activeTab === "tests" ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] text-slate-400">
                    Verify real output against expected test cases:
                  </p>
                  <div className="flex gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 border-slate-700 bg-slate-900 px-2 text-[11px] text-slate-200"
                      onClick={() =>
                        setTestCases((prev) => [
                          ...prev,
                          {
                            id: `tc-${Date.now()}`,
                            name: `Case ${prev.length + 1}`,
                            stdin: "",
                            expectedOutput: "",
                          },
                        ])
                      }
                    >
                      <Plus className="size-3" /> Add Case
                    </Button>
                    {testCases.length > 0 ? (
                      <Button
                        type="button"
                        size="sm"
                        disabled={running}
                        className="h-7 bg-emerald-600 px-2.5 text-[11px] text-white hover:bg-emerald-500"
                        onClick={() => runCompilation(true)}
                      >
                        Run All
                      </Button>
                    ) : null}
                  </div>
                </div>

                {testCases.length === 0 ? (
                  <p className="py-6 text-center text-slate-500">
                    Click <strong>Add Case</strong> to check custom stdin against expected stdout.
                  </p>
                ) : (
                  testCases.map((tc, i) => {
                    const outcome = result?.testCaseResults?.[i];
                    return (
                      <div
                        key={tc.id}
                        className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-900/70 p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Input
                            value={tc.name}
                            onChange={(e) =>
                              setTestCases((prev) =>
                                prev.map((x) => (x.id === tc.id ? { ...x, name: e.target.value } : x))
                              )
                            }
                            className="h-6 border-slate-700 bg-slate-950 text-[11px] font-semibold"
                          />
                          {outcome ? (
                            <Badge variant={outcome.passed ? "success" : "destructive"} className="text-[10px]">
                              {outcome.passed ? (
                                <>
                                  <CheckCircle2 className="size-3 mr-1" /> Pass
                                </>
                              ) : (
                                <>
                                  <XCircle className="size-3 mr-1" /> Fail
                                </>
                              )}
                            </Badge>
                          ) : null}
                          <button
                            type="button"
                            onClick={() =>
                              setTestCases((prev) => prev.filter((x) => x.id !== tc.id))
                            }
                            className="text-slate-500 hover:text-rose-400"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2">
                          <Textarea
                            rows={2}
                            placeholder="Stdin"
                            value={tc.stdin}
                            onChange={(e) =>
                              setTestCases((prev) =>
                                prev.map((x) => (x.id === tc.id ? { ...x, stdin: e.target.value } : x))
                              )
                            }
                            className="border-slate-800 bg-slate-950 font-mono text-[11px]"
                          />
                          <Textarea
                            rows={2}
                            placeholder="Expected Stdout"
                            value={tc.expectedOutput}
                            onChange={(e) =>
                              setTestCases((prev) =>
                                prev.map((x) =>
                                  x.id === tc.id ? { ...x, expectedOutput: e.target.value } : x
                                )
                              )
                            }
                            className="border-slate-800 bg-slate-950 font-mono text-[11px]"
                          />
                        </div>
                        {outcome && !outcome.passed ? (
                          <pre className="overflow-x-auto rounded bg-rose-950/30 p-2 font-mono text-[10px] text-rose-200">
                            Actual: {outcome.actualOutput || outcome.error || "(empty)"}
                          </pre>
                        ) : null}
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              /* Debugger Diagnostics + Optional AI Debug */
              <div className="space-y-3">
                {result?.diagnostics && result.diagnostics.length > 0 ? (
                  <div className="space-y-2">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
                      <Bug className="size-3.5 text-rose-400" />
                      Click any line to inspect in editor:
                    </p>
                    {result.diagnostics.map((d, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => d.line && jumpToLine(d.line)}
                        className="flex w-full items-start gap-2 rounded-xl border border-slate-800 bg-slate-900 p-2.5 text-left transition-colors hover:border-indigo-500/50 cursor-pointer"
                      >
                        <Badge
                          variant={d.severity === "error" ? "destructive" : "warning"}
                          className="shrink-0 text-[10px]"
                        >
                          {d.line ? `L${d.line}${d.column ? `:${d.column}` : ""}` : d.severity}
                        </Badge>
                        <span className="font-mono text-[11px] text-slate-200">{d.message}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400">
                    {result
                      ? "No compiler warnings or runtime tracebacks detected."
                      : "Run your program to inspect line-by-line compiler diagnostics."}
                  </p>
                )}

                {allowAiDebug ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="violet"
                    onClick={requestAiDebug}
                    disabled={aiDebugLoading}
                    className="w-full text-xs"
                  >
                    {aiDebugLoading ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Bot className="size-3.5" />
                    )}
                    {result?.compilerError || result?.stderr
                      ? "AI Debug & Fix Errors"
                      : "AI Code Review & Edge Cases"}
                  </Button>
                ) : (
                  <p className="rounded-lg border border-slate-800 bg-slate-900/70 p-2 text-[11px] text-slate-400">
                    AI hints are disabled during live graded examinations; use real compiler line diagnostics above to debug your code.
                  </p>
                )}

                {aiDebugOutput ? (
                  <div className="rounded-xl border border-indigo-500/30 bg-slate-900/95 p-3 text-slate-100">
                    <RichAiResponse
                      content={aiDebugOutput}
                      onRunInCompiler={(fixedCode, lang) => {
                        setCodeValue(fixedCode);
                        if (lang in LANGUAGE_META) {
                          setLanguage(lang as StudioLanguage);
                        }
                        toast.success("Loaded suggested fix into editor — click Compile & Run to test.");
                      }}
                    />
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
