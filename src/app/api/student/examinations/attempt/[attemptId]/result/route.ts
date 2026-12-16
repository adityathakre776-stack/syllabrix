import { NextResponse } from "next/server";
import { getApiAuthContext } from "@/lib/auth/session";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";

export async function GET(
  _request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const auth = await getApiAuthContext("student");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (!hasAdminSecretKey()) {
    return NextResponse.json({ error: "Server secret key required." }, { status: 503 });
  }

  const { attemptId } = await context.params;
  const admin = createAdminClient();

  const { data: attempt } = await admin
    .from("examination_attempts")
    .select(
      "*, examinations(id, title, ends_at, passing_marks, result_visibility, results_published, courses(code, title), subjects(title))"
    )
    .eq("id", attemptId)
    .single();

  if (!attempt || attempt.student_id !== auth.ctx.student.id) {
    return NextResponse.json({ error: "Result not found." }, { status: 404 });
  }

  if (attempt.status === "in_progress") {
    return NextResponse.json(
      { error: "Attempt is still in progress." },
      { status: 409 }
    );
  }

  const exam = attempt.examinations as unknown as {
    id: string;
    title: string;
    ends_at: string;
    passing_marks: number;
    result_visibility: "instant" | "after_end" | "manual_approval";
    results_published: boolean;
    courses: { code: string; title: string } | null;
    subjects: { title: string } | null;
  };

  const now = new Date();
  const isReleased =
    exam.results_published ||
    exam.result_visibility === "instant" ||
    (exam.result_visibility === "after_end" && now >= new Date(exam.ends_at));

  if (!isReleased) {
    return NextResponse.json({
      released: false,
      attempt: {
        id: attempt.id,
        status: attempt.status,
        submittedAt: attempt.submitted_at,
        examTitle: exam.title,
      },
      message:
        exam.result_visibility === "after_end"
          ? `Results and answer keys will unlock after the exam window ends (${new Date(exam.ends_at).toLocaleString()}).`
          : "Results are awaiting administrator review and publication.",
    });
  }

  const { data: answers } = await admin
    .from("student_answers")
    .select(
      "id, question_id, selected_option_ids, answer_text, is_correct, marks_awarded, requires_manual_grading, evaluator_feedback, questions(question_text, question_type, difficulty, marks, correct_answer, explanation, subjects(title), question_options(id, option_label, option_text, is_correct, order_index))"
    )
    .eq("attempt_id", attemptId);

  return NextResponse.json({
    released: true,
    attempt: {
      id: attempt.id,
      status: attempt.status,
      examTitle: exam.title,
      course: exam.courses,
      subject: exam.subjects,
      totalMarks: attempt.total_marks,
      obtainedMarks: attempt.obtained_marks,
      percentage: attempt.percentage,
      correctCount: attempt.correct_count,
      incorrectCount: attempt.incorrect_count,
      unansweredCount: attempt.unanswered_count,
      timeTakenSeconds: attempt.time_taken_seconds,
      passed: attempt.passed,
      submittedAt: attempt.submitted_at,
      adminRemarks: attempt.admin_remarks,
    },
    breakdown: (answers ?? []).map((a) => {
      const q = a.questions as unknown as {
        question_text: string;
        question_type: string;
        difficulty: string;
        marks: number;
        correct_answer: string | null;
        explanation: string | null;
        subjects: { title: string } | null;
        question_options: Array<{
          id: string;
          option_label: string;
          option_text: string;
          is_correct: boolean;
        }>;
      };
      return {
        questionId: a.question_id,
        questionText: q.question_text,
        questionType: q.question_type,
        difficulty: q.difficulty,
        subjectTitle: q.subjects?.title || exam.subjects?.title || "General",
        maxMarks: q.marks,
        marksAwarded: a.marks_awarded,
        isCorrect: a.is_correct,
        requiresManualGrading: a.requires_manual_grading,
        selectedOptionIds: a.selected_option_ids,
        answerText: a.answer_text,
        correctAnswer: q.correct_answer,
        explanation: q.explanation,
        evaluatorFeedback: a.evaluator_feedback,
        options: q.question_options,
      };
    }),
  });
}
