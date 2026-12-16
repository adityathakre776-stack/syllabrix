import { NextResponse } from "next/server";
import { getApiAuthContext } from "@/lib/auth/session";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { gradeQuestionResponse, type GradableQuestion } from "@/lib/grading/evaluate";
import { recordStudentLearningActivity } from "@/lib/gamification";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getApiAuthContext("student");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (!hasAdminSecretKey()) {
    return NextResponse.json({ error: "Server secret key required." }, { status: 503 });
  }

  const { id } = await context.params;
  const admin = createAdminClient();

  const { data: test } = await admin
    .from("custom_tests")
    .select("*")
    .eq("id", id)
    .single();

  if (!test || test.student_id !== auth.ctx.student.id) {
    return NextResponse.json({ error: "Practice test not found." }, { status: 404 });
  }

  const [{ data: qs }, { data: ans }] = await Promise.all([
    admin
      .from("questions")
      .select(
        "id, question_text, question_type, difficulty, marks, code_snippet, code_language, image_url, correct_answer, explanation, question_options(id, option_label, option_text, is_correct, order_index)"
      )
      .in("id", test.question_ids),
    admin
      .from("custom_test_answers")
      .select("*")
      .eq("custom_test_id", id),
  ]);

  const isSubmitted = test.status === "submitted";
  const qMap = new Map((qs ?? []).map((q) => [q.id, q]));

  // NEVER expose is_correct, correct_answer, or explanation before submission!
  const questions = (test.question_ids as string[])
    .map((qId) => qMap.get(qId))
    .filter(Boolean)
    .map((q) => {
      const item = q!;
      const opts = [...(item.question_options ?? [])].sort(
        (a, b) => a.order_index - b.order_index
      );
      return {
        id: item.id,
        questionText: item.question_text,
        questionType: item.question_type,
        difficulty: item.difficulty,
        marks: item.marks,
        codeSnippet: item.code_snippet,
        codeLanguage: item.code_language,
        imageUrl: item.image_url,
        ...(isSubmitted
          ? { correctAnswer: item.correct_answer, explanation: item.explanation }
          : {}),
        options: opts.map((o) => ({
          id: o.id,
          label: o.option_label,
          text: o.option_text,
          ...(isSubmitted ? { isCorrect: o.is_correct } : {}),
        })),
      };
    });

  return NextResponse.json({
    test,
    questions,
    answers: ans ?? [],
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getApiAuthContext("student");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  const admin = createAdminClient();

  const { data: test } = await admin
    .from("custom_tests")
    .select("*")
    .eq("id", id)
    .single();

  if (!test || test.student_id !== auth.ctx.student.id) {
    return NextResponse.json({ error: "Practice test not found." }, { status: 404 });
  }
  if (test.status === "submitted") {
    return NextResponse.json({ error: "Test already submitted." }, { status: 409 });
  }

  if (body.action === "pause" || body.action === "resume") {
    if (body.action === "pause" && !test.allow_pause) {
      return NextResponse.json({ error: "Pausing is disabled for this test." }, { status: 403 });
    }
    const nextStatus = body.action === "pause" ? "paused" : "in_progress";
    await admin
      .from("custom_tests")
      .update({
        status: nextStatus,
        paused_at: nextStatus === "paused" ? new Date().toISOString() : null,
        elapsed_seconds:
          typeof body.elapsedSeconds === "number"
            ? body.elapsedSeconds
            : test.elapsed_seconds,
      })
      .eq("id", id);
    return NextResponse.json({ ok: true, status: nextStatus });
  }

  if (typeof body.questionId === "string") {
    await admin.from("custom_test_answers").upsert(
      {
        custom_test_id: id,
        question_id: body.questionId,
        selected_option_ids: Array.isArray(body.selectedOptionIds)
          ? body.selectedOptionIds
          : [],
        answer_text: typeof body.answerText === "string" ? body.answerText : null,
        is_marked_for_review: Boolean(body.isMarkedForReview),
      },
      { onConflict: "custom_test_id,question_id" }
    );
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Invalid action." }, { status: 400 });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getApiAuthContext("student");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  const admin = createAdminClient();

  const { data: test } = await admin
    .from("custom_tests")
    .select("*")
    .eq("id", id)
    .single();

  if (!test || test.student_id !== auth.ctx.student.id) {
    return NextResponse.json({ error: "Test not found." }, { status: 404 });
  }
  if (test.status === "submitted") {
    return NextResponse.json({ ok: true, alreadySubmitted: true });
  }

  const [{ data: qs }, { data: ans }] = await Promise.all([
    admin
      .from("questions")
      .select(
        "id, question_type, marks, negative_marks, correct_answer, accepted_answers, question_options(id, option_label, option_text, is_correct)"
      )
      .in("id", test.question_ids),
    admin.from("custom_test_answers").select("*").eq("custom_test_id", id),
  ]);

  const ansMap = new Map(
    (ans ?? []).map((a) => [
      a.question_id,
      {
        selectedOptionIds: a.selected_option_ids ?? [],
        answerText: a.answer_text,
        isMarked: a.is_marked_for_review,
      },
    ])
  );

  let totalMarks = 0;
  let obtainedMarks = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;

  for (const q of (qs ?? []) as unknown as GradableQuestion[]) {
    totalMarks += Number(q.marks);
    const resp = ansMap.get(q.id);
    const graded = gradeQuestionResponse(q, resp, false);
    if (!graded.isAnswered) unansweredCount++;
    else if (graded.isCorrect) correctCount++;
    else if (graded.isCorrect === false) incorrectCount++;
    obtainedMarks += Math.max(0, graded.marksAwarded);

    await admin.from("custom_test_answers").upsert(
      {
        custom_test_id: id,
        question_id: q.id,
        selected_option_ids: resp?.selectedOptionIds ?? [],
        answer_text: resp?.answerText ?? null,
        is_marked_for_review: resp?.isMarked ?? false,
        is_correct: graded.isCorrect,
        marks_awarded: Math.max(0, graded.marksAwarded),
      },
      { onConflict: "custom_test_id,question_id" }
    );
  }

  const percentage =
    totalMarks > 0 ? Number(((obtainedMarks / totalMarks) * 100).toFixed(2)) : 0;

  await admin
    .from("custom_tests")
    .update({
      status: "submitted",
      submitted_at: new Date().toISOString(),
      elapsed_seconds:
        typeof body.elapsedSeconds === "number" ? body.elapsedSeconds : test.elapsed_seconds,
      total_marks: totalMarks,
      obtained_marks: Number(obtainedMarks.toFixed(2)),
      percentage,
      correct_count: correctCount,
      incorrect_count: incorrectCount,
      unanswered_count: unansweredCount,
    })
    .eq("id", id);

  await recordStudentLearningActivity(auth.ctx.student.id, 25, [
    {
      badgeKey: "practice_starter",
      title: "Practice Pioneer",
      description: "Completed your first custom practice test on SYLLABRIX.",
      icon: "sparkles",
      xpAwarded: 50,
    },
  ]);

  return NextResponse.json({
    ok: true,
    obtainedMarks,
    totalMarks,
    percentage,
  });
}
