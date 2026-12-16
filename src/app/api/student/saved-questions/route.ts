import { NextResponse } from "next/server";
import { getApiAuthContext } from "@/lib/auth/session";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const auth = await getApiAuthContext("student");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  // Only return saved questions whose question was previously submitted by this student in an exam or custom test!
  const { data } = await db
    .from("saved_questions")
    .select(
      "id, notes, created_at, questions(id, question_text, question_type, difficulty, explanation, correct_answer, courses(code, title), subjects(title), question_options(option_label, option_text, is_correct))"
    )
    .eq("student_id", auth.ctx.student.id)
    .order("created_at", { ascending: false });

  return NextResponse.json({ saved: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await getApiAuthContext("student");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  if (!body || typeof body.questionId !== "string") {
    return NextResponse.json({ error: "Question id required." }, { status: 400 });
  }

  const userClient = await createClient();
  const { error } = await userClient.from("saved_questions").upsert(
    {
      student_id: auth.ctx.student.id,
      question_id: body.questionId,
      notes: typeof body.notes === "string" ? body.notes : null,
    },
    { onConflict: "student_id,question_id" }
  );

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const auth = await getApiAuthContext("student");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { searchParams } = new URL(request.url);
  const questionId = searchParams.get("questionId");
  if (!questionId) return NextResponse.json({ error: "Question id required." }, { status: 400 });

  const userClient = await createClient();
  await userClient
    .from("saved_questions")
    .delete()
    .eq("student_id", auth.ctx.student.id)
    .eq("question_id", questionId);

  return NextResponse.json({ ok: true });
}
