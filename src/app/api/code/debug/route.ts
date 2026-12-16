import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiAuthContext } from "@/lib/auth/session";
import { generateWithAi } from "@/lib/ai/provider";

const debugSchema = z.object({
  language: z.enum(["c", "cpp", "python", "javascript", "java", "sql"]),
  code: z.string().min(1).max(30000),
  stdin: z.string().max(4000).optional(),
  compilerError: z.string().max(12000).optional(),
  stderr: z.string().max(12000).optional(),
  stdout: z.string().max(12000).optional(),
});

export async function POST(request: Request) {
  const auth = await getApiAuthContext();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = debugSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid debug request." }, { status: 400 });
  }

  const d = parsed.data;
  const errText = `${d.compilerError || ""}\n${d.stderr || ""}`.trim();

  const numberedCode = d.code
    .split(/\r?\n/)
    .map((line, idx) => `${String(idx + 1).padStart(2, " ")} | ${line}`)
    .join("\n");

  const aiRes = await generateWithAi({
    userId: auth.ctx.userId,
    role: auth.ctx.role,
    feature: "study_assistant",
    reasoningEffort: "none",
    systemPrompt: `You are a real-time compiler debugging assistant for ${d.language.toUpperCase()}.
Explain the exact bug by referencing the specific line numbers, state why the compiler/runtime flagged it, and provide the clean fixed code inside a \`\`\`${d.language} code block. Format headings and bullet points cleanly.`,
    userPrompt: `Source Code (with line numbers):
\`\`\`${d.language}
${numberedCode}
\`\`\`

${d.stdin ? `Stdin:\n${d.stdin}\n\n` : ""}${errText ? `Compiler / Runtime Diagnostics:\n${errText}` : `Stdout Observed:\n${d.stdout || "(empty)"}\nReview this code for edge cases, warnings, or logic improvements.`}`,
  });

  if (!aiRes.ok) {
    return NextResponse.json(
      { error: aiRes.error || "AI debugger unavailable." },
      { status: aiRes.configured ? 502 : 503 }
    );
  }

  return NextResponse.json({
    ok: true,
    explanation: aiRes.text,
  });
}
