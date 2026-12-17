import { NextResponse } from "next/server";
import { getApiAuthContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { CompilerLanguage } from "@/lib/compiler/execute";
import {
  type CompilerTestCaseSpec,
  normalizeCompilerLanguage,
  parseCodingTestCases,
  resolveCourseCompilerLanguage,
} from "@/lib/compiler/languages";

export interface PracticeDrill {
  id: string;
  title: string;
  language: CompilerLanguage;
  lockedLanguage?: CompilerLanguage | null;
  difficulty: "easy" | "medium" | "hard";
  courseCode: string;
  prompt: string;
  starterCode: string;
  sampleStdin?: string;
  expectedOutput?: string;
  testCases?: CompilerTestCaseSpec[];
}

const STARTER_DRILLS: PracticeDrill[] = [
  {
    id: "drill-c-patterns",
    title: "C Pattern Printing: Asterisk & Number Pyramids",
    language: "c",
    difficulty: "easy",
    courseCode: "C-LAB",
    prompt:
      "Write a C program to print the 5-row right-aligned/centered asterisk pattern (a) and 5-row repeating digit pyramid (b).",
    starterCode: `#include <stdio.h>

int main(void) {
    int rows = 5;

    // Pattern (a): Stars
    for (int i = 1; i <= rows; i++) {
        for (int s = 1; s <= rows - i; s++) printf(" ");
        for (int j = 1; j <= i; j++) printf("* ");
        printf("\\n");
    }

    printf("\\n");

    // Pattern (b): Repeating digits
    for (int i = 1; i <= rows; i++) {
        for (int s = 1; s <= rows - i; s++) printf(" ");
        for (int j = 1; j <= i; j++) printf("%d ", i);
        printf("\\n");
    }
    return 0;
}`,
    sampleStdin: "",
  },
  {
    id: "drill-c-array-avg",
    title: "C Program: Sum & Average of 5 Numbers Using Array",
    language: "c",
    difficulty: "easy",
    courseCode: "C-LAB",
    prompt:
      "Read 5 integers into an array from stdin, calculate their sum and average, and print Sum and Average.",
    starterCode: `#include <stdio.h>

int main(void) {
    int arr[5];
    int sum = 0;

    for (int i = 0; i < 5; i++) {
        if (scanf("%d", &arr[i]) != 1) {
            fprintf(stderr, "Expected 5 integer inputs via stdin\\n");
            return 1;
        }
        sum += arr[i];
    }

    double avg = sum / 5.0;
    printf("Sum = %d\\nAverage = %.2f\\n", sum, avg);
    return 0;
}`,
    sampleStdin: "10 20 30 40 50",
    expectedOutput: "Sum = 150\nAverage = 30.00",
  },
  {
    id: "drill-cpp-stl",
    title: "C++ Sort & Binary Search on Vector",
    language: "cpp",
    difficulty: "medium",
    courseCode: "CPP-LAB",
    prompt:
      "Given N and an array of integers followed by target X, sort the numbers and check whether X exists using std::binary_search.",
    starterCode: `#include <algorithm>
#include <iostream>
#include <vector>
using namespace std;

int main() {
    int n, target;
    if (!(cin >> n)) return 0;
    vector<int> nums(n);
    for (int i = 0; i < n; i++) cin >> nums[i];
    cin >> target;

    sort(nums.begin(), nums.end());
    for (int x : nums) cout << x << " ";
    cout << "\\nFound " << target << ": "
         << (binary_search(nums.begin(), nums.end(), target) ? "YES" : "NO") << "\\n";
    return 0;
}`,
    sampleStdin: "5\n42 7 19 3 25\n19",
    expectedOutput: "3 7 19 25 42\nFound 19: YES",
  },
  {
    id: "drill-sql-queries",
    title: "SQL Practice: Filter & Rank Top Scorers",
    language: "sql",
    difficulty: "medium",
    courseCode: "SQL-LAB",
    prompt:
      "Create an exam_scores table, insert sample student rows, and query students scoring >= 80 sorted highest-first.",
    starterCode: `CREATE TABLE exam_scores (
  student_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  course TEXT NOT NULL,
  score INTEGER NOT NULL
);

INSERT INTO exam_scores VALUES
  ('SYL-101', 'Aarav', 'C', 92),
  ('SYL-102', 'Meera', 'C++', 74),
  ('SYL-103', 'Rohan', 'C', 88),
  ('SYL-104', 'Priya', 'Web Dev', 96);

SELECT student_id, name, course, score
FROM exam_scores
WHERE score >= 80
ORDER BY score DESC;`,
    sampleStdin: "",
  },
];

function inferLanguageFromQuestion(qText: string, qType: string): CompilerLanguage {
  if (qType === "sql") return "sql";
  const lower = qText.toLowerCase();
  if (/\bc\+\+|cpp|std::|cout|vector</.test(lower)) return "cpp";
  if (/\bpython|def |print\(/.test(lower)) return "python";
  if (/\bjavascript|node|console\.log/.test(lower)) return "javascript";
  if (/\bjava\b|system\.out/.test(lower)) return "java";
  return "c";
}

function defaultTemplateFor(lang: CompilerLanguage): string {
  switch (lang) {
    case "c":
      return `#include <stdio.h>\n\nint main(void) {\n    // Write your C solution here\n    return 0;\n}`;
    case "cpp":
      return `#include <iostream>\nusing namespace std;\n\nint main() {\n    // Write your C++ solution here\n    return 0;\n}`;
    case "python":
      return `# Write your Python solution here\ndef solve():\n    pass\n\nif __name__ == "__main__":\n    solve()\n`;
    case "javascript":
      return `// Node.js 20 solution\nconst fs = require("fs");\nconst input = fs.readFileSync(0, "utf8").trim();\nconsole.log(input);\n`;
    case "java":
      return `import java.util.*;\n\npublic class Prog {\n    public static void main(String[] args) {\n        System.out.println("Hello SYLLABRIX");\n    }\n}`;
    case "sql":
      return `SELECT 1 + 1 AS result;`;
  }
}

export async function GET() {
  const auth = await getApiAuthContext("student");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const supabase = await createClient();
  const { data: bankQuestions } = await supabase
    .from("questions")
    .select(
      "id, question_text, question_type, difficulty, code_language, code_snippet, accepted_answers, courses(code, title)"
    )
    .in("question_type", ["coding", "sql"])
    .eq("status", "published")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(20);

  const bankDrills: PracticeDrill[] = (bankQuestions ?? []).map((q) => {
    const crs = q.courses as unknown as { code: string; title: string } | null;
    const courseLocked = resolveCourseCompilerLanguage(crs);
    const explicitLang = normalizeCompilerLanguage(q.code_language);
    const lang =
      q.question_type === "sql"
        ? "sql"
        : courseLocked ||
          explicitLang ||
          inferLanguageFromQuestion(`${q.code_language || ""} ${q.question_text}`, q.question_type);
    const cases = parseCodingTestCases(q.accepted_answers);
    return {
      id: q.id,
      title: q.question_text.split(/\r?\n/)[0].slice(0, 75),
      language: lang,
      lockedLanguage: q.question_type === "sql" ? "sql" : courseLocked || explicitLang,
      difficulty: (q.difficulty as "easy" | "medium" | "hard") || "medium",
      courseCode: crs?.code || "BANK",
      prompt: q.question_text,
      starterCode: q.code_snippet || defaultTemplateFor(lang),
      sampleStdin: cases[0]?.stdin,
      expectedOutput: cases[0]?.expectedOutput,
      testCases: cases,
    };
  });

  return NextResponse.json({
    drills: [...bankDrills, ...STARTER_DRILLS],
  });
}
