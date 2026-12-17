import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiAuthContext } from "@/lib/auth/session";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { createBulkNotifications } from "@/lib/notifications";
import {
  inferStudioLanguage,
  normalizeCompilerLanguage,
  resolveCourseCompilerLanguage,
} from "@/lib/compiler/languages";
import { logAuditEvent } from "@/lib/audit";

const optionSchema = z.object({
  optionLabel: z.string().trim().min(1).max(10),
  optionText: z.string().trim().min(1),
  isCorrect: z.boolean().default(false),
});

const testCaseDraftSchema = z.object({
  name: z.string().max(80).default("Sample 1"),
  stdin: z.string().max(4000).default(""),
  expectedOutput: z.string().max(4000).default(""),
});

const questionDraftSchema = z.object({
  questionType: z.enum([
    "mcq",
    "multi_select",
    "true_false",
    "fill_blank",
    "short_answer",
    "long_answer",
    "coding",
    "sql",
    "image_based",
  ]),
  difficulty: z.enum(["easy", "medium", "hard"]).default("medium"),
  questionText: z.string().trim().min(2),
  marks: z.number().positive().default(1),
  negativeMarks: z.number().min(0).default(0),
  options: z.array(optionSchema).default([]),
  correctAnswer: z.string().default(""),
  explanation: z.string().default(""),
  codeLanguage: z.string().max(30).optional().nullable(),
  codeSnippet: z.string().max(15000).optional().nullable(),
  sampleStdin: z.string().max(4000).optional().nullable(),
  expectedOutput: z.string().max(4000).optional().nullable(),
  testCases: z.array(testCaseDraftSchema).max(5).optional(),
});

const publishSchema = z.object({
  courseId: z.string().uuid(),
  subjectId: z.string().uuid().optional().nullable().or(z.literal("")),
  jobId: z.string().uuid().optional().nullable(),
  outputMode: z.enum(["practice", "assignment", "test", "paper"]),
  title: z.string().trim().min(2).max(200),
  durationMinutes: z.number().int().min(5).max(360).default(45),
  passingMarks: z.number().min(0).default(0),
  dueAt: z.string().optional().nullable(),
  instructions: z.string().max(4000).optional(),
  assignedStudentIds: z.array(z.string().uuid()).default([]),
  questions: z.array(questionDraftSchema).min(1, "Approve at least one question before publishing."),
});

export async function POST(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = publishSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid publish payload." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();

  const { data: courseRow } = await db
    .from("courses")
    .select("code, title")
    .eq("id", d.courseId)
    .maybeSingle();
  const courseCompilerLang = resolveCourseCompilerLanguage(courseRow);

  // Resolve or auto-create subject cleanly if Admin only picked Course
  let resolvedSubjectId = d.subjectId?.trim() || "";
  if (!resolvedSubjectId) {
    const { data: firstSub } = await db
      .from("subjects")
      .select("id")
      .eq("course_id", d.courseId)
      .is("deleted_at", null)
      .order("order_index")
      .limit(1)
      .maybeSingle();

    if (firstSub) {
      resolvedSubjectId = firstSub.id;
    } else {
      const { data: createdSub, error: subErr } = await db
        .from("subjects")
        .insert({
          course_id: d.courseId,
          code: `SUB-${crypto.randomBytes(2).toString("hex").toUpperCase()}`,
          title: "Core Topics",
          order_index: 1,
        })
        .select("id")
        .single();
      if (subErr || !createdSub) {
        return NextResponse.json(
          { error: subErr?.message || "Failed to resolve subject." },
          { status: 400 }
        );
      }
      resolvedSubjectId = createdSub.id;
    }
  }

  // 1. Insert all approved questions into the Question Bank with options
  const savedQuestionIds: string[] = [];
  let totalMarks = 0;

  for (const q of d.questions) {
    totalMarks += Number(q.marks || 1);
    const isCodeOrSql = q.questionType === "coding" || q.questionType === "sql";
    const resolvedLang = isCodeOrSql
      ? q.questionType === "sql"
        ? "sql"
        : courseCompilerLang ||
          normalizeCompilerLanguage(q.codeLanguage) ||
          inferStudioLanguage(q.questionText, "c")
      : null;

    const testCasesPayload = isCodeOrSql
      ? q.testCases && q.testCases.length > 0
        ? q.testCases
        : q.sampleStdin || q.expectedOutput
          ? [
              {
                name: "Sample 1",
                stdin: q.sampleStdin ?? "",
                expectedOutput: q.expectedOutput ?? "",
              },
            ]
          : []
      : [];

    const { data: qRow, error: qErr } = await db
      .from("questions")
      .insert({
        course_id: d.courseId,
        subject_id: resolvedSubjectId,
        question_type: q.questionType,
        difficulty: q.difficulty,
        question_text: q.questionText,
        code_language: resolvedLang,
        code_snippet: q.codeSnippet || null,
        accepted_answers: testCasesPayload,
        marks: q.marks,
        negative_marks: q.negativeMarks,
        correct_answer: q.correctAnswer || null,
        explanation: q.explanation || null,
        source: "ai_generated",
        ai_job_id: d.jobId || null,
        is_verified: true,
        status: "published",
        created_by: auth.ctx.userId,
      })
      .select("id")
      .single();

    if (qErr || !qRow) {
      return NextResponse.json(
        { error: qErr?.message || "Failed while saving approved questions." },
        { status: 400 }
      );
    }

    savedQuestionIds.push(qRow.id);

    if (q.options.length > 0) {
      await db.from("question_options").insert(
        q.options.map((o, oIdx) => ({
          question_id: qRow.id,
          option_label: o.optionLabel,
          option_text: o.optionText,
          is_correct: Boolean(o.isCorrect),
          order_index: oIdx,
        }))
      );
    }
  }

  // Backend-generated paper code & identifier
  const codeSuffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  const autoCode = `SYL-${d.outputMode.toUpperCase().slice(0, 3)}-${new Date().getFullYear()}-${codeSuffix}`;

  // 2. Always create a Question Paper record cleanly (backend auto-ID)
  const { data: paperRow, error: paperErr } = await db
    .from("question_papers")
    .insert({
      title: d.title,
      course_id: d.courseId,
      subject_id: resolvedSubjectId,
      paper_code: autoCode,
      total_marks: totalMarks,
      duration_minutes: d.durationMinutes,
      instructions:
        d.instructions ||
        "Read every question carefully before submitting your responses.",
      status: "published",
      created_by: auth.ctx.userId,
    })
    .select("id")
    .single();

  if (paperErr || !paperRow) {
    return NextResponse.json(
      { error: paperErr?.message || "Failed to generate paper." },
      { status: 400 }
    );
  }

  await db.from("paper_questions").insert(
    savedQuestionIds.map((qId, idx) => ({
      paper_id: paperRow.id,
      question_id: qId,
      order_index: idx,
    }))
  );

  let createdResourceId = paperRow.id;
  let redirectTo = "/admin/paper-builder";

  // 3. Create Examination (for Practice or Test) OR Assignment directly when selected
  if (d.outputMode === "practice" || d.outputMode === "test") {
    const startsAt = new Date();
    const endsAt = new Date(
      startsAt.getTime() + (d.outputMode === "practice" ? 30 : 7) * 86_400_000
    );

    const { data: exam, error: examErr } = await db
      .from("examinations")
      .insert({
        title: d.title,
        description:
          d.outputMode === "practice"
            ? `Practice set (${autoCode})`
            : `Assessment (${autoCode})`,
        course_id: d.courseId,
        subject_id: resolvedSubjectId,
        paper_id: paperRow.id,
        starts_at: startsAt.toISOString(),
        ends_at: endsAt.toISOString(),
        duration_minutes: d.durationMinutes,
        total_marks: totalMarks,
        passing_marks:
          d.passingMarks > 0 ? Math.min(d.passingMarks, totalMarks) : Math.round(totalMarks * 0.4),
        negative_marking_enabled: false,
        randomize_questions: true,
        randomize_options: true,
        max_attempts: d.outputMode === "practice" ? 5 : 1,
        result_visibility: "instant",
        results_published: true,
        instructions:
          d.instructions ||
          (d.outputMode === "practice"
            ? "Self-paced practice assessment with instant results and explanations."
            : "Timed examination. Responses auto-save continuously."),
        status: "active",
        created_by: auth.ctx.userId,
      })
      .select("id")
      .single();

    if (examErr || !exam) {
      return NextResponse.json(
        { error: examErr?.message || "Failed to publish test." },
        { status: 400 }
      );
    }

    await db.from("examination_questions").insert(
      savedQuestionIds.map((qId, idx) => ({
        examination_id: exam.id,
        question_id: qId,
        order_index: idx,
      }))
    );

    if (d.assignedStudentIds.length > 0) {
      await db.from("examination_assignments").insert(
        d.assignedStudentIds.map((sid) => ({
          examination_id: exam.id,
          student_id: sid,
          assigned_by: auth.ctx.userId,
        }))
      );

      const { data: stus } = await db
        .from("students")
        .select("user_id")
        .in("id", d.assignedStudentIds);
      if (stus && stus.length > 0) {
        await createBulkNotifications(
          stus.map((s) => s.user_id),
          {
            title: `New ${d.outputMode === "practice" ? "Practice Test" : "Examination"}: ${d.title}`,
            message: `${savedQuestionIds.length} questions • ${totalMarks} marks • ${d.durationMinutes} mins.`,
            category: "examination",
            link: "/student/examinations",
          }
        );
      }
    } else {
      const { data: enrolled } = await db
        .from("enrollments")
        .select("students!inner(user_id)")
        .eq("course_id", d.courseId);
      const userIds = (enrolled ?? []).map(
        (e) => (e.students as unknown as { user_id: string }).user_id
      );
      if (userIds.length > 0) {
        await createBulkNotifications(userIds, {
          title: `New ${d.outputMode === "practice" ? "Practice Test" : "Examination"}: ${d.title}`,
          message: `${savedQuestionIds.length} questions • ${totalMarks} marks.`,
          category: "examination",
          link: "/student/examinations",
        });
      }
    }

    createdResourceId = exam.id;
    redirectTo = "/admin/examinations";
  } else if (d.outputMode === "assignment") {
    const formattedPromptSheet = d.questions
      .map(
        (q, idx) =>
          `Q${idx + 1} (${q.marks}m): ${q.questionText}${
            q.options.length > 0
              ? "\n" + q.options.map((o) => `  (${o.optionLabel}) ${o.optionText}`).join("\n")
              : ""
          }`
      )
      .join("\n\n");

    const dueAtIso = d.dueAt
      ? new Date(d.dueAt).toISOString()
      : new Date(Date.now() + 7 * 86_400_000).toISOString();

    const { data: asg, error: asgErr } = await db
      .from("assignments")
      .insert({
        title: d.title,
        description: `AI-generated coursework (${autoCode}) • ${d.questions.length} problems`,
        instructions: `${d.instructions ? `${d.instructions}\n\n` : ""}${formattedPromptSheet}`,
        course_id: d.courseId,
        subject_id: resolvedSubjectId,
        due_at: dueAtIso,
        max_marks: totalMarks,
        allow_resubmission: true,
        allow_late_submission: false,
        status: "published",
        created_by: auth.ctx.userId,
      })
      .select("id")
      .single();

    if (asgErr || !asg) {
      return NextResponse.json(
        { error: asgErr?.message || "Failed to publish assignment." },
        { status: 400 }
      );
    }

    createdResourceId = asg.id;
    redirectTo = "/admin/assignments";
  }

  if (d.jobId) {
    await db
      .from("ai_generation_jobs")
      .update({
        status: "completed",
        approved_count: savedQuestionIds.length,
        generated_questions: d.questions,
      })
      .eq("id", d.jobId);
  }

  await logAuditEvent({
    actorUserId: auth.ctx.userId,
    actorRole: "admin",
    action: `ai_studio.published_${d.outputMode}`,
    entityType: d.outputMode,
    entityId: createdResourceId,
    metadata: { code: autoCode, questionsCount: savedQuestionIds.length },
  });

  return NextResponse.json({
    ok: true,
    code: autoCode,
    savedQuestionCount: savedQuestionIds.length,
    createdResourceId,
    redirectTo,
  });
}
