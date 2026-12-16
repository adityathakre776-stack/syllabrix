import { NextResponse } from "next/server";
import { getApiAuthContext } from "@/lib/auth/session";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { gradeQuestionResponse, type GradableQuestion } from "@/lib/grading/evaluate";
import { recordStudentLearningActivity } from "@/lib/gamification";
import { createNotification } from "@/lib/notifications";
import { logAuditEvent } from "@/lib/audit";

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
  const body = await request.json().catch(() => ({}));
  const autoSubmitted = Boolean(body?.autoSubmitted);

  const admin = createAdminClient();
  const { data: attempt } = await admin
    .from("examination_attempts")
    .select("*, examinations(*)")
    .eq("id", attemptId)
    .single();

  if (!attempt || attempt.student_id !== auth.ctx.student.id) {
    return NextResponse.json({ error: "Examination attempt not found." }, { status: 404 });
  }

  if (attempt.status !== "in_progress") {
    return NextResponse.json({ ok: true, alreadySubmitted: true, status: attempt.status });
  }

  const exam = attempt.examinations as unknown as {
    id: string;
    title: string;
    passing_marks: number;
    negative_marking_enabled: boolean;
    result_visibility: string;
    results_published: boolean;
    duration_minutes: number;
  };

  const [{ data: examQs }, { data: savedAns }] = await Promise.all([
    admin
      .from("examination_questions")
      .select(
        "marks_override, negative_marks_override, questions!inner(id, question_type, marks, negative_marks, correct_answer, accepted_answers, question_options(id, option_label, option_text, is_correct))"
      )
      .eq("examination_id", exam.id),
    admin
      .from("student_answers")
      .select("question_id, selected_option_ids, answer_text, is_marked_for_review")
      .eq("attempt_id", attemptId),
  ]);

  const ansMap = new Map(
    (savedAns ?? []).map((a) => [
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
  let hasManualGrading = false;

  for (const eq of examQs ?? []) {
    const q = eq.questions as unknown as GradableQuestion;
    const effectiveQuestion: GradableQuestion = {
      ...q,
      marks: eq.marks_override ?? q.marks,
      negative_marks: eq.negative_marks_override ?? q.negative_marks,
    };
    totalMarks += Number(effectiveQuestion.marks);

    const response = ansMap.get(q.id);
    const graded = gradeQuestionResponse(
      effectiveQuestion,
      response,
      exam.negative_marking_enabled
    );

    if (graded.requiresManualGrading) hasManualGrading = true;
    if (!graded.isAnswered) unansweredCount++;
    else if (graded.isCorrect === true) correctCount++;
    else if (graded.isCorrect === false) incorrectCount++;

    obtainedMarks += graded.marksAwarded;

    await admin.from("student_answers").upsert(
      {
        attempt_id: attemptId,
        question_id: q.id,
        selected_option_ids: response?.selectedOptionIds ?? [],
        answer_text: response?.answerText ?? null,
        is_marked_for_review: response?.isMarked ?? false,
        is_correct: graded.isCorrect,
        marks_awarded: graded.marksAwarded,
        requires_manual_grading: graded.requiresManualGrading,
      },
      { onConflict: "attempt_id,question_id" }
    );
  }

  const now = new Date();
  const timeTakenSeconds = Math.max(
    1,
    Math.min(
      exam.duration_minutes * 60,
      Math.round((now.getTime() - new Date(attempt.started_at).getTime()) / 1000)
    )
  );
  const roundedObtained = Number(obtainedMarks.toFixed(2));
  const percentage =
    totalMarks > 0
      ? Number(((Math.max(0, roundedObtained) / totalMarks) * 100).toFixed(2))
      : 0;
  const finalStatus = hasManualGrading
    ? "pending_evaluation"
    : autoSubmitted
      ? "evaluated"
      : "evaluated";
  const passed = hasManualGrading ? null : roundedObtained >= Number(exam.passing_marks);

  await admin
    .from("examination_attempts")
    .update({
      submitted_at: now.toISOString(),
      status: finalStatus,
      total_marks: totalMarks,
      obtained_marks: roundedObtained,
      percentage,
      correct_count: correctCount,
      incorrect_count: incorrectCount,
      unanswered_count: unansweredCount,
      time_taken_seconds: timeTakenSeconds,
      passed,
    })
    .eq("id", attemptId);

  const badges = [
    {
      badgeKey: "first_exam",
      title: "Exam Challenger",
      description: "Completed your first official examination on SYLLABRIX.",
      icon: "award",
      xpAwarded: 75,
    },
  ];
  if (!hasManualGrading && percentage >= 95) {
    badges.push({
      badgeKey: "high_achiever_95",
      title: "Precision Scholar",
      description: "Scored 95% or higher on an examination.",
      icon: "trophy",
      xpAwarded: 150,
    });
  }

  await recordStudentLearningActivity(auth.ctx.student.id, 40, badges);

  await createNotification({
    userId: auth.ctx.userId,
    title: `Submitted: ${exam.title}`,
    message: hasManualGrading
      ? "Your exam was submitted and awaits manual evaluation for descriptive/coding answers."
      : `Exam submitted successfully.`,
    category: "examination",
    link: `/student/results/${attemptId}`,
  });

  await logAuditEvent({
    actorUserId: auth.ctx.userId,
    actorRole: "student",
    action: autoSubmitted ? "examination.auto_submitted" : "examination.submitted",
    entityType: "examination_attempt",
    entityId: attemptId,
    metadata: { examId: exam.id, status: finalStatus },
  });

  return NextResponse.json({
    ok: true,
    attemptId,
    status: finalStatus,
    canViewResultNow:
      exam.result_visibility === "instant" || exam.results_published,
  });
}
