import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getApiAuthContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { deterministicShuffle } from "@/lib/grading/evaluate";
import {
  inferStudioLanguage,
  normalizeCompilerLanguage,
  parseCodingTestCases,
  resolveCourseCompilerLanguage,
} from "@/lib/compiler/languages";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getApiAuthContext("student");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (!hasAdminSecretKey()) {
    return NextResponse.json({ error: "SUPABASE_SECRET_KEY required for secure exam engine." }, { status: 503 });
  }

  const { id: examId } = await context.params;
  const userClient = await createClient();
  const admin = createAdminClient();
  const studentId = auth.ctx.student.id;

  // Verify student has authorized access via RLS
  const { data: exam } = await userClient
    .from("examinations")
    .select("*, courses(code, title)")
    .eq("id", examId)
    .is("deleted_at", null)
    .single();

  if (!exam) {
    return NextResponse.json(
      { error: "Examination not found or not assigned to your account." },
      { status: 404 }
    );
  }

  const now = new Date();
  const startsAt = new Date(exam.starts_at);
  const endsAt = new Date(exam.ends_at);

  if (now < startsAt) {
    return NextResponse.json(
      { error: `This examination opens on ${startsAt.toLocaleString()}.` },
      { status: 403 }
    );
  }
  if (now > endsAt) {
    return NextResponse.json(
      { error: "This examination window has closed." },
      { status: 403 }
    );
  }

  // Check existing attempts
  const { data: existingAttempts } = await admin
    .from("examination_attempts")
    .select("*")
    .eq("examination_id", examId)
    .eq("student_id", studentId)
    .order("attempt_number", { ascending: true });

  const attempts = existingAttempts ?? [];
  let activeAttempt = attempts.find((a) => a.status === "in_progress");

  if (activeAttempt && new Date(activeAttempt.expires_at) <= now) {
    return NextResponse.json(
      {
        error: "Your active attempt timer expired. Please submit or view your attempt status.",
        expiredAttemptId: activeAttempt.id,
      },
      { status: 409 }
    );
  }

  // Load examination questions via server admin client
  const { data: examQuestions } = await admin
    .from("examination_questions")
    .select(
      "order_index, marks_override, questions!inner(id, question_text, question_type, difficulty, image_url, code_snippet, code_language, accepted_answers, marks, negative_marks, question_options(id, option_label, option_text, image_url, order_index))"
    )
    .eq("examination_id", examId)
    .order("order_index", { ascending: true });

  const examCourse = (exam as { courses?: { code?: string; title?: string } | null }).courses ?? null;
  const courseCompilerLanguage = resolveCourseCompilerLanguage(examCourse);

  const rawQuestions = (examQuestions ?? []).map((eq) => {
    const q = eq.questions as unknown as {
      id: string;
      question_text: string;
      question_type: string;
      difficulty: string;
      image_url: string | null;
      code_snippet: string | null;
      code_language: string | null;
      accepted_answers: unknown;
      marks: number;
      negative_marks: number;
      question_options: Array<{
        id: string;
        option_label: string;
        option_text: string;
        image_url: string | null;
        order_index: number;
      }>;
    };
    return {
      ...q,
      marks: eq.marks_override ?? q.marks,
    };
  });

  if (rawQuestions.length === 0) {
    return NextResponse.json(
      { error: "This examination has no questions configured." },
      { status: 400 }
    );
  }

  if (!activeAttempt) {
    if (attempts.length >= exam.max_attempts) {
      return NextResponse.json(
        { error: `Maximum attempt limit (${exam.max_attempts}) reached.` },
        { status: 403 }
      );
    }

    const seed = crypto.randomBytes(8).toString("hex");
    const orderedIds = exam.randomize_questions
      ? deterministicShuffle(rawQuestions.map((q) => q.id), seed)
      : rawQuestions.map((q) => q.id);

    const durationDeadline = new Date(now.getTime() + exam.duration_minutes * 60_000);
    const expiresAt = durationDeadline < endsAt ? durationDeadline : endsAt;
    const computedTotalMarks = rawQuestions.reduce((s, q) => s + Number(q.marks), 0);
    const nextAttemptNumber =
      attempts.reduce((maxNum, a) => Math.max(maxNum, Number(a.attempt_number || 0)), 0) + 1;

    const { data: created, error: createErr } = await admin
      .from("examination_attempts")
      .insert({
        examination_id: examId,
        student_id: studentId,
        attempt_number: nextAttemptNumber,
        question_order: orderedIds,
        option_seed: seed,
        started_at: now.toISOString(),
        expires_at: expiresAt.toISOString(),
        status: "in_progress",
        total_marks: computedTotalMarks || Number(exam.total_marks),
      })
      .select("*")
      .single();

    if (createErr || !created) {
      // Recover idempotently if concurrent start requests (e.g. React StrictMode / double-click) raced on unique constraint
      const isUniqueConflict =
        createErr?.code === "23505" ||
        (createErr?.message || "").includes("examination_attempts_unique");

      if (isUniqueConflict) {
        const { data: reloadedAttempts } = await admin
          .from("examination_attempts")
          .select("*")
          .eq("examination_id", examId)
          .eq("student_id", studentId)
          .order("attempt_number", { ascending: false });

        const concurrentActive = (reloadedAttempts ?? []).find(
          (a) => a.status === "in_progress"
        );
        if (concurrentActive) {
          if (new Date(concurrentActive.expires_at) <= now) {
            return NextResponse.json(
              {
                error:
                  "Your active attempt timer expired. Please submit or view your attempt status.",
                expiredAttemptId: concurrentActive.id,
              },
              { status: 409 }
            );
          }
          activeAttempt = concurrentActive;
        }
      }

      if (!activeAttempt) {
        return NextResponse.json(
          { error: createErr?.message || "Could not initialize attempt." },
          { status: 500 }
        );
      }
    } else {
      activeAttempt = created;
    }
  }

  // Load saved responses for this attempt
  const { data: savedAnswers } = await admin
    .from("student_answers")
    .select("question_id, selected_option_ids, answer_text, is_marked_for_review")
    .eq("attempt_id", activeAttempt.id);

  // Order questions according to activeAttempt.question_order and NEVER include answer keys!
  const qMap = new Map(rawQuestions.map((q) => [q.id, q]));
  const orderedQuestions = (activeAttempt.question_order.length > 0
    ? activeAttempt.question_order.map((id: string) => qMap.get(id)).filter(Boolean)
    : rawQuestions) as typeof rawQuestions;

  const sanitizedQuestions = orderedQuestions.map((q) => {
    const sortedOpts = [...(q.question_options ?? [])].sort(
      (a, b) => a.order_index - b.order_index
    );
    const finalOpts = exam.randomize_options
      ? deterministicShuffle(sortedOpts, `${activeAttempt.option_seed || activeAttempt.id}:${q.id}`)
      : sortedOpts;

    const isCodeOrSql = q.question_type === "coding" || q.question_type === "sql";
    const explicitQLang = normalizeCompilerLanguage(q.code_language);
    const lockedLanguage = isCodeOrSql
      ? q.question_type === "sql"
        ? "sql"
        : courseCompilerLanguage || explicitQLang || null
      : courseCompilerLanguage;

    const resolvedLanguage = isCodeOrSql
      ? q.question_type === "sql"
        ? "sql"
        : lockedLanguage || inferStudioLanguage(q.question_text, "c")
      : courseCompilerLanguage;

    const sampleTestCases = isCodeOrSql ? parseCodingTestCases(q.accepted_answers) : [];

    return {
      id: q.id,
      questionText: q.question_text,
      questionType: q.question_type,
      difficulty: q.difficulty,
      imageUrl: q.image_url,
      codeSnippet: q.code_snippet,
      codeLanguage: resolvedLanguage,
      lockedLanguage,
      sampleTestCases,
      marks: q.marks,
      negativeMarks: exam.negative_marking_enabled ? q.negative_marks : 0,
      options: finalOpts.map((o, idx) => ({
        id: o.id,
        label: String.fromCharCode(65 + idx),
        text: o.option_text,
        imageUrl: o.image_url,
      })),
    };
  });

  return NextResponse.json({
    ok: true,
    attempt: {
      id: activeAttempt.id,
      examinationId: exam.id,
      title: exam.title,
      courseCompilerLanguage,
      instructions: exam.instructions,
      negativeMarkingEnabled: exam.negative_marking_enabled,
      startedAt: activeAttempt.started_at,
      expiresAt: activeAttempt.expires_at,
      serverNow: now.toISOString(),
      totalMarks: activeAttempt.total_marks,
    },
    questions: sanitizedQuestions,
    savedAnswers: savedAnswers ?? [],
  });
}
