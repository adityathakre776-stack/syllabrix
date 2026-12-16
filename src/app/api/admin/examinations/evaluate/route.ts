import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiAuthContext } from "@/lib/auth/session";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { createNotification } from "@/lib/notifications";
import { logAuditEvent } from "@/lib/audit";

const evaluateSchema = z.object({
  attemptId: z.string().uuid(),
  adminRemarks: z.string().max(2000).optional(),
  grades: z.array(
    z.object({
      answerId: z.string().uuid(),
      marksAwarded: z.number(),
      isCorrect: z.boolean().nullable().optional(),
      feedback: z.string().max(2000).optional(),
    })
  ),
});

export async function GET(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { searchParams } = new URL(request.url);
  const examId = searchParams.get("examId");

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  let query = db
    .from("examination_attempts")
    .select(
      "*, examinations(id, title, total_marks, passing_marks, results_published, courses(code, title)), students(id, user_id, student_id_code, batch, profiles(full_name, email)), student_answers(id, question_id, selected_option_ids, answer_text, is_correct, marks_awarded, requires_manual_grading, evaluator_feedback, questions(question_text, question_type, marks, correct_answer, question_options(id, option_label, option_text, is_correct)))"
    )
    .neq("status", "in_progress")
    .order("submitted_at", { ascending: false })
    .limit(100);

  if (examId && examId !== "all") {
    query = query.eq("examination_id", examId);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ attempts: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = evaluateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid evaluation payload." }, { status: 400 });
  }

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();

  for (const g of parsed.data.grades) {
    await db
      .from("student_answers")
      .update({
        marks_awarded: g.marksAwarded,
        is_correct: g.isCorrect ?? g.marksAwarded > 0,
        requires_manual_grading: false,
        evaluator_feedback: g.feedback || null,
      })
      .eq("id", g.answerId)
      .eq("attempt_id", parsed.data.attemptId);
  }

  const { data: attempt } = await db
    .from("examination_attempts")
    .select(
      "id, total_marks, examination_id, examinations(title, passing_marks), students(user_id), student_answers(is_correct, marks_awarded, selected_option_ids, answer_text)"
    )
    .eq("id", parsed.data.attemptId)
    .single();

  if (!attempt) return NextResponse.json({ error: "Attempt not found." }, { status: 404 });

  const answers = (attempt.student_answers ?? []) as Array<{
    is_correct: boolean | null;
    marks_awarded: number;
    selected_option_ids: string[];
    answer_text: string | null;
  }>;

  const obtainedMarks = Number(
    answers.reduce((sum, a) => sum + Number(a.marks_awarded ?? 0), 0).toFixed(2)
  );
  const totalMarks = Number(attempt.total_marks) || 100;
  const percentage = Number(((Math.max(0, obtainedMarks) / totalMarks) * 100).toFixed(2));
  const exam = attempt.examinations as unknown as {
    title: string;
    passing_marks: number;
  };
  const passed = obtainedMarks >= Number(exam?.passing_marks ?? 0);

  const correctCount = answers.filter((a) => a.is_correct === true).length;
  const incorrectCount = answers.filter((a) => a.is_correct === false).length;

  await db
    .from("examination_attempts")
    .update({
      status: "evaluated",
      obtained_marks: obtainedMarks,
      percentage,
      correct_count: correctCount,
      incorrect_count: incorrectCount,
      passed,
      evaluated_by: auth.ctx.userId,
      evaluated_at: new Date().toISOString(),
      admin_remarks: parsed.data.adminRemarks || null,
    })
    .eq("id", parsed.data.attemptId);

  const stu = attempt.students as unknown as { user_id: string } | null;
  if (stu?.user_id) {
    await createNotification({
      userId: stu.user_id,
      title: `Evaluation Completed: ${exam?.title || "Examination"}`,
      message: `Your submission has been graded (${obtainedMarks}/${totalMarks}).`,
      category: "result",
      link: "/student/results",
    });
  }

  await logAuditEvent({
    actorUserId: auth.ctx.userId,
    actorRole: "admin",
    action: "examination.attempt_evaluated",
    entityType: "examination_attempt",
    entityId: parsed.data.attemptId,
    metadata: { obtainedMarks, totalMarks, passed },
  });

  return NextResponse.json({ ok: true, obtainedMarks, percentage, passed });
}
