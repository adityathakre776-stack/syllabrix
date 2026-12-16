import "server-only";

export type CompilerLanguage =
  | "c"
  | "cpp"
  | "python"
  | "javascript"
  | "java"
  | "sql";

export interface CompilerDiagnostic {
  line: number | null;
  column: number | null;
  severity: "error" | "warning" | "note";
  message: string;
}

export interface ExecutionResult {
  ok: boolean;
  language: CompilerLanguage;
  compilerName: string;
  status: "success" | "compile_error" | "runtime_error" | "timeout" | "service_error";
  exitCode: number;
  stdout: string;
  stderr: string;
  compilerOutput: string;
  compilerError: string;
  diagnostics: CompilerDiagnostic[];
  executionTimeMs: number;
}

interface WandboxConfig {
  compilers: string[];
  options?: string;
  compilerOptionRaw?: string;
  runtimeOptionRaw?: string;
}

const WANDBOX_MAP: Record<CompilerLanguage, WandboxConfig> = {
  c: {
    compilers: ["gcc-13.2.0-c", "gcc-head-c"],
    options: "warning,c17",
  },
  cpp: {
    compilers: ["gcc-13.2.0", "gcc-head"],
    options: "warning,c++20",
  },
  python: {
    compilers: ["cpython-3.15.2", "cpython-head"],
  },
  javascript: {
    compilers: ["nodejs-20.17.0", "nodejs-18.20.4"],
  },
  java: {
    compilers: ["openjdk-jdk-22+36", "openjdk-jdk-21+35"],
  },
  sql: {
    compilers: ["sqlite-3.46.1", "sqlite-3.35.5"],
  },
};

export function parseCompilerDiagnostics(
  language: CompilerLanguage,
  compilerError: string,
  stderr: string
): CompilerDiagnostic[] {
  const combined = `${compilerError}\n${stderr}`.trim();
  if (!combined) return [];

  const diagnostics: CompilerDiagnostic[] = [];
  const seen = new Set<string>();

  for (const rawLine of combined.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    if (language === "c" || language === "cpp" || language === "java") {
      // e.g. prog.c:4:18: error: expected ';' before '}' token
      // or Main.java:5: error: ';' expected
      const m = line.match(/^[^:\s]+:(\d+):(?:(\d+):)?\s*(error|warning|note):\s*(.+)$/i);
      if (m) {
        const diag: CompilerDiagnostic = {
          line: Number(m[1]),
          column: m[2] ? Number(m[2]) : null,
          severity: m[3].toLowerCase() as "error" | "warning" | "note",
          message: m[4].trim(),
        };
        const key = `${diag.line}:${diag.severity}:${diag.message}`;
        if (!seen.has(key)) {
          seen.add(key);
          diagnostics.push(diag);
        }
        continue;
      }
    }

    if (language === "python") {
      // Traceback lines: File "...", line 6, in <module>
      const m = line.match(/^File\s+"[^"]+",\s+line\s+(\d+)/i);
      if (m) {
        const lineNum = Number(m[1]);
        const key = `py:${lineNum}`;
        if (!seen.has(key)) {
          seen.add(key);
          diagnostics.push({
            line: lineNum,
            column: null,
            severity: "error",
            message: `Exception triggered near line ${lineNum}`,
          });
        }
        continue;
      }
      if (/^(SyntaxError|IndentationError|NameError|TypeError|ValueError|ZeroDivisionError|IndexError|KeyError|RuntimeError|AttributeError):/i.test(line)) {
        const last = diagnostics[diagnostics.length - 1];
        if (last && last.message.startsWith("Exception triggered")) {
          last.message = line;
        } else {
          diagnostics.push({
            line: null,
            column: null,
            severity: "error",
            message: line,
          });
        }
        continue;
      }
    }

    if (language === "javascript") {
      const m = line.match(/(?:prog\.js|evalmachine\.\<anonymous\>|<anonymous>):(\d+)(?::(\d+))?/);
      if (m) {
        diagnostics.push({
          line: Number(m[1]),
          column: m[2] ? Number(m[2]) : null,
          severity: "error",
          message: line,
        });
        continue;
      }
      if (/^(SyntaxError|ReferenceError|TypeError|RangeError):/i.test(line)) {
        const last = diagnostics[diagnostics.length - 1];
        if (last && !last.message.includes("Error:")) {
          last.message = line;
        } else {
          diagnostics.push({ line: null, column: null, severity: "error", message: line });
        }
        continue;
      }
    }

    if (language === "sql") {
      const m = line.match(/(?:Error:\s*)?near line (\d+):\s*(.+)/i);
      if (m) {
        diagnostics.push({
          line: Number(m[1]),
          column: null,
          severity: "error",
          message: m[2].trim(),
        });
        continue;
      }
    }
  }

  return diagnostics.slice(0, 15);
}

function normalizeSqlSource(rawSql: string): string {
  const trimmed = rawSql.trim();
  const hasDotDirectives = /^\s*\.(headers|mode|separator)/im.test(trimmed);
  if (hasDotDirectives) return trimmed;
  return `.headers on\n.mode column\n${trimmed}`;
}

export async function executeCodeReal({
  language,
  code,
  stdin = "",
}: {
  language: CompilerLanguage;
  code: string;
  stdin?: string;
}): Promise<ExecutionResult> {
  const endpoint =
    process.env.COMPILER_API_URL?.trim() || "https://wandbox.org/api/compile.json";
  const cfg = WANDBOX_MAP[language];
  const preparedCode =
    language === "sql"
      ? normalizeSqlSource(code)
      : language === "java"
        ? code.replace(/\bpublic\s+class\s+/g, "class ")
        : code;

  const startedAt = Date.now();
  let lastErrorMsg = "Compiler service did not respond.";

  for (const compilerName of cfg.compilers) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "SYLLABRIX-LMS/1.0",
        },
        signal: AbortSignal.timeout(22000),
        body: JSON.stringify({
          code: preparedCode,
          compiler: compilerName,
          stdin,
          ...(cfg.options ? { options: cfg.options } : {}),
          save: false,
        }),
      });

      if (!res.ok) {
        lastErrorMsg = `Compiler API HTTP ${res.status}`;
        continue;
      }

      const data = (await res.json()) as {
        status?: string;
        signal?: string;
        compiler_output?: string;
        compiler_error?: string;
        program_output?: string;
        program_error?: string;
      };

      const elapsed = Date.now() - startedAt;
      const exitCode = Number(data.status ?? (data.compiler_error ? 1 : 0));
      const compilerOutput = data.compiler_output ?? "";
      const compilerError = data.compiler_error ?? "";
      const stdout = data.program_output ?? "";
      const stderr = data.program_error ?? "";

      const hasCompileFailure =
        Boolean(compilerError.trim()) &&
        (exitCode !== 0 || (!stdout && !stderr && /\berror:/i.test(compilerError)));

      const status: ExecutionResult["status"] =
        data.signal && /kill|xcpu|alrm/i.test(data.signal)
          ? "timeout"
          : hasCompileFailure
            ? "compile_error"
            : exitCode !== 0
              ? "runtime_error"
              : "success";

      const diagnostics = parseCompilerDiagnostics(language, compilerError, stderr);

      return {
        ok: status === "success",
        language,
        compilerName,
        status,
        exitCode: Number.isNaN(exitCode) ? 1 : exitCode,
        stdout,
        stderr: data.signal ? `${stderr}\n[Terminated by signal: ${data.signal}]`.trim() : stderr,
        compilerOutput,
        compilerError,
        diagnostics,
        executionTimeMs: elapsed,
      };
    } catch (err) {
      lastErrorMsg = err instanceof Error ? err.message : "Execution timeout or network error.";
    }
  }

  return {
    ok: false,
    language,
    compilerName: cfg.compilers[0],
    status: /abort|timeout/i.test(lastErrorMsg) ? "timeout" : "service_error",
    exitCode: 1,
    stdout: "",
    stderr: lastErrorMsg,
    compilerOutput: "",
    compilerError: "",
    diagnostics: [
      {
        line: null,
        column: null,
        severity: "error",
        message: lastErrorMsg,
      },
    ],
    executionTimeMs: Date.now() - startedAt,
  };
}
