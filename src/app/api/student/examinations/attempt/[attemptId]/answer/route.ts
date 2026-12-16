import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiAuthContext } from "@/lib/auth/session";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";

const saveSchema = z.object({
  questionId: z.string().uuid(),
  selectedOptionIds: z.array(z.string().uuid()).default([]),
  answerText: z.string().max(25000).optional().nullable(),
  isMarkedForReview: z.boolean().default(false),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const auth = await getApiAuthContext("student");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (!hasAdminSecretKey()) {
    return NextResponse.json({ error: "Server secret key required." }, { status: 503 });
  }

  const { attemptId } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = saveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid answer payload." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: attempt } = await admin
    .from("examination_attempts")
    .select("id, student_id, status, expires_at")
    .eq("id", attemptId)
    .single();

  if (!attempt || attempt.student_id !== auth.ctx.student.id) {
    return NextResponse.json({ error: "Attempt not found." }, { status: 404 });
  }

  if (attempt.status !== "in_progress") {
    return NextResponse.json({ error: "Attempt has already been submitted." }, { status: 409 });
  }

  // Allow 15s network grace window beyond expires_at for final auto-save
  if (Date.now() > new Date(attempt.expires_at).getTime() + 15_000) {
    return NextResponse.json({ error: "Time expired.", timeExpired: true }, { status: 409 });
  }

  const { error } = await admin.from("student_answers").upsert(
    {
      attempt_id: attemptId,
      question_id: parsed.data.questionId,
      selected_option_ids: parsed.data.selectedOptionIds,
      answer_text: parsed.data.answerText ?? null,
      is_marked_for_review: parsed.data.isMarkedForReview,
      answered_at: new Date().toISOString(),
    },
    { onConflict: "attempt_id,question_id" }
  );

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({ ok: true, savedAt: new Date().toISOString() });
}
