import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  executeCodeReal,
  type CompilerLanguage,
  type ExecutionResult,
} from "@/lib/compiler/execute";

const testCaseSchema = z.object({
  name: z.string().max(80).optional(),
  stdin: z.string().max(4000).default(""),
  expectedOutput: z.string().max(4000).optional(),
});

const executeSchema = z.object({
  language: z.enum(["c", "cpp", "python", "javascript", "java", "sql"]),
  code: z.string().min(1, "Enter code to compile and run.").max(50000),
  stdin: z.string().max(10000).default(""),
  testCases: z.array(testCaseSchema).max(5).optional(),
});

function normalizeOutput(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.replace(/\s+$/g, ""))
    .join("\n")
    .trim();
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Sign in to use the real-time compiler." }, { status: 401 });
  }

  const rl = checkRateLimit(`compiler:${user.id}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Wait a few seconds before running again." },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = executeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid execution payload." },
      { status: 400 }
    );
  }

  const { language, code, stdin, testCases } = parsed.data;

  const result: ExecutionResult = await executeCodeReal({
    language: language as CompilerLanguage,
    code,
    stdin,
  });

  if (!testCases || testCases.length === 0) {
    return NextResponse.json(result);
  }

  // Run batch test cases only if primary compile didn't fail fatally
  const caseResults = [];
  if (result.status === "compile_error") {
    for (let idx = 0; idx < testCases.length; idx++) {
      caseResults.push({
        name: testCases[idx].name || `Case ${idx + 1}`,
        passed: false,
        actualOutput: "",
        expectedOutput: testCases[idx].expectedOutput ?? "",
        error: result.compilerError || "Compilation failed",
      });
    }
  } else {
    for (let idx = 0; idx < testCases.length; idx++) {
      const tc = testCases[idx];
      const tcRun = await executeCodeReal({
        language: language as CompilerLanguage,
        code,
        stdin: tc.stdin,
      });
      const actualNorm = normalizeOutput(tcRun.stdout);
      const expectedNorm = tc.expectedOutput !== undefined ? normalizeOutput(tc.expectedOutput) : null;
      const passed =
        tcRun.ok && (expectedNorm === null || actualNorm === expectedNorm);
      caseResults.push({
        name: tc.name || `Case ${idx + 1}`,
        passed,
        actualOutput: tcRun.stdout,
        expectedOutput: tc.expectedOutput ?? "",
        error: tcRun.stderr || tcRun.compilerError || "",
        executionTimeMs: tcRun.executionTimeMs,
      });
    }
  }

  return NextResponse.json({
    ...result,
    testCaseResults: caseResults,
  });
}
