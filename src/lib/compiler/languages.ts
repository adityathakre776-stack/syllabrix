export type StudioLanguage =
  | "c"
  | "cpp"
  | "python"
  | "javascript"
  | "java"
  | "sql";

export interface CompilerTestCaseSpec {
  name: string;
  stdin: string;
  expectedOutput: string;
}

export const VALID_COMPILER_LANGUAGES: ReadonlySet<StudioLanguage> = new Set([
  "c",
  "cpp",
  "python",
  "javascript",
  "java",
  "sql",
]);

export function normalizeCompilerLanguage(raw?: string | null): StudioLanguage | null {
  if (!raw) return null;
  const lower = raw.trim().toLowerCase();
  if (lower === "c++" || lower === "cpp" || lower === "cxx") return "cpp";
  if (lower === "c" || lower === "c11" || lower === "c17" || lower === "gcc") return "c";
  if (lower === "py" || lower === "python" || lower === "python3") return "python";
  if (lower === "js" || lower === "javascript" || lower === "node" || lower === "nodejs" || lower === "ts" || lower === "typescript") {
    return "javascript";
  }
  if (lower === "java" || lower === "openjdk") return "java";
  if (lower === "sql" || lower === "sqlite" || lower === "mysql" || lower === "postgres" || lower === "postgresql") {
    return "sql";
  }
  return null;
}

/**
 * Infers a strict single compiler language from a course's code/title.
 * Checks C++ before C so "C++" never matches "C". Returns null for general/multi-language courses.
 */
export function resolveCourseCompilerLanguage(
  course?: { code?: string | null; title?: string | null } | null
): StudioLanguage | null {
  if (!course) return null;
  const combined = `${course.code || ""} ${course.title || ""}`.trim().toLowerCase();
  if (!combined) return null;

  if (/\bc\+\+\b|c\+\+|\bcpp\b/.test(combined)) return "cpp";
  if (/\bpython\b|\bpy\b/.test(combined)) return "python";
  if (/\bsql\b|\bdbms\b|\bdatabase\b|\bmysql\b|\bsqlite\b|\bpostgres/.test(combined)) return "sql";
  if (/\bjavascript\b|\bnode\b|\btypescript\b|\breact\b|\bweb\s*dev\b|\bfrontend\b/.test(combined)) {
    return "javascript";
  }
  if (/\bjava\b/.test(combined)) return "java";
  // Match C carefully on token/word boundaries without matching "cyber", "cloud", "computer", etc.
  if (
    /^c$/.test((course.code || "").trim().toLowerCase()) ||
    /^c[-_\s]?\d*/i.test((course.code || "").trim()) && !/^c(?:s|se|ode|loud|yber|om)/i.test((course.code || "").trim()) ||
    /\bc\s+lang(?:uage)?\b|\bc\s+prog(?:ramming)?\b|\bprogramming\s+in\s+c\b|\bansi\s+c\b|\bbasic\s+c\b/.test(
      combined
    ) ||
    /^c\b/.test((course.title || "").trim().toLowerCase())
  ) {
    return "c";
  }

  return null;
}

export function inferStudioLanguage(
  hint?: string | null,
  fallback: StudioLanguage = "c"
): StudioLanguage {
  const exact = normalizeCompilerLanguage(hint);
  if (exact) return exact;

  const lower = (hint || "").toLowerCase();
  if (/\bsql\b|select\s+.*\s+from|create\s+table/.test(lower)) return "sql";
  if (/\bc\+\+\b|c\+\+|\bcpp\b|std::|iostream|vector</.test(lower)) return "cpp";
  if (/\bpython\b|\bdef\s+|\bprint\(/.test(lower)) return "python";
  if (/\bjavascript\b|\bnode\b|console\.log/.test(lower)) return "javascript";
  if (/\bjava\b|system\.out\.print/.test(lower)) return "java";
  if (/\bc\b|\bc\s+program\b|#include\s*<stdio/.test(lower)) return "c";
  return fallback;
}

export function getDefaultStarterCode(lang: StudioLanguage): string {
  switch (lang) {
    case "c":
      return `#include <stdio.h>\n\nint main(void) {\n    // Write your C solution here\n    return 0;\n}`;
    case "cpp":
      return `#include <iostream>\nusing namespace std;\n\nint main() {\n    // Write your C++ solution here\n    return 0;\n}`;
    case "python":
      return `def solve():\n    pass\n\nif __name__ == "__main__":\n    solve()\n`;
    case "javascript":
      return `const fs = require("fs");\nconst input = fs.readFileSync(0, "utf8").trim();\nconsole.log(input);\n`;
    case "java":
      return `import java.util.*;\n\nclass Main {\n    public static void main(String[] args) {\n        System.out.println("Ready");\n    }\n}`;
    case "sql":
      return `-- Write your SQL query below\nSELECT 1 AS result;`;
  }
}

export function parseCodingTestCases(raw: unknown): CompilerTestCaseSpec[] {
  if (!Array.isArray(raw)) return [];
  const out: CompilerTestCaseSpec[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (item && typeof item === "object" && !Array.isArray(item)) {
      const rec = item as Record<string, unknown>;
      if ("stdin" in rec || "expectedOutput" in rec) {
        out.push({
          name: String(rec.name || `Case ${out.length + 1}`),
          stdin: String(rec.stdin ?? ""),
          expectedOutput: String(rec.expectedOutput ?? ""),
        });
      }
    }
  }
  return out.slice(0, 5);
}
