import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiAuthContext } from "@/lib/auth/session";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { logAuditEvent } from "@/lib/audit";

const optionSchema = z.object({
  optionLabel: z.string().trim().min(1).max(10),
  optionText: z.string().trim().min(1).max(2000),
  isCorrect: z.boolean().default(false),
});

const questionSchema = z.object({
  courseId: z.string().uuid(),
  subjectId: z.string().uuid(),
  chapterId: z.string().uuid().optional().nullable(),
  topicId: z.string().uuid().optional().nullable(),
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
  questionText: z.string().trim().min(3).max(8000),
  imageUrl: z.string().trim().optional().nullable(),
  codeSnippet: z.string().max(15000).optional().nullable(),
  codeLanguage: z.string().max(40).optional().nullable(),
  marks: z.number().positive().max(200).default(1),
  negativeMarks: z.number().min(0).max(50).default(0),
  correctAnswer: z.string().max(10000).optional().nullable(),
  acceptedAnswers: z
    .array(
      z.union([
        z.string(),
        z.object({
          name: z.string().max(80).optional(),
          stdin: z.string().max(4000).default(""),
          expectedOutput: z.string().max(4000).default(""),
        }),
      ])
    )
    .optional(),
  explanation: z.string().max(10000).optional().nullable(),
  referenceMaterial: z.string().max(2000).optional().nullable(),
  language: z.string().max(40).default("English"),
  tags: z.array(z.string()).optional(),
  status: z.enum(["draft", "published", "archived"]).default("published"),
  options: z.array(optionSchema).optional(),
});

export async function GET(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { searchParams } = new URL(request.url);
  const courseId = searchParams.get("courseId");
  const subjectId = searchParams.get("subjectId");
  const chapterId = searchParams.get("chapterId");
  const difficulty = searchParams.get("difficulty");
  const questionType = searchParams.get("questionType");
  const status = searchParams.get("status");
  const q = (searchParams.get("q") || "").trim().toLowerCase();

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  let query = db
    .from("questions")
    .select(
      "*, courses(id, code, title), subjects(id, code, title), chapters(id, title), topics(id, title), question_options(id, option_label, option_text, is_correct, order_index)"
    )
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(300);

  if (courseId && courseId !== "all") query = query.eq("course_id", courseId);
  if (subjectId && subjectId !== "all") query = query.eq("subject_id", subjectId);
  if (chapterId && chapterId !== "all") query = query.eq("chapter_id", chapterId);
  if (difficulty && difficulty !== "all") query = query.eq("difficulty", difficulty);
  if (questionType && questionType !== "all") query = query.eq("question_type", questionType);
  if (status && status !== "all") query = query.eq("status", status);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const filtered = (data ?? []).filter((row) =>
    !q ? true : row.question_text.toLowerCase().includes(q)
  );

  return NextResponse.json({ questions: filtered });
}

export async function POST(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();

  if (body?.action === "duplicate" && typeof body.id === "string") {
    const { data: src } = await db
      .from("questions")
      .select("*, question_options(*)")
      .eq("id", body.id)
      .single();

    if (!src) return NextResponse.json({ error: "Source question not found." }, { status: 404 });

    const { data: dup, error: dupErr } = await db
      .from("questions")
      .insert({
        course_id: src.course_id,
        subject_id: src.subject_id,
        chapter_id: src.chapter_id,
        topic_id: src.topic_id,
        question_type: src.question_type,
        difficulty: src.difficulty,
        question_text: `${src.question_text} (Copy)`,
        image_url: src.image_url,
        code_snippet: src.code_snippet,
        code_language: src.code_language,
        marks: src.marks,
        negative_marks: src.negative_marks,
        correct_answer: src.correct_answer,
        accepted_answers: src.accepted_answers,
        explanation: src.explanation,
        reference_material: src.reference_material,
        language: src.language,
        tags: src.tags,
        source: "manual",
        status: src.status,
        created_by: auth.ctx.userId,
      })
      .select("*")
      .single();

    if (dupErr || !dup) {
      return NextResponse.json({ error: dupErr?.message || "Duplicate failed." }, { status: 400 });
    }

    const opts = (src.question_options ?? []) as Array<{
      option_label: string;
      option_text: string;
      is_correct: boolean;
      order_index: number;
    }>;
    if (opts.length > 0) {
      await db.from("question_options").insert(
        opts.map((o) => ({
          question_id: dup.id,
          option_label: o.option_label,
          option_text: o.option_text,
          is_correct: o.is_correct,
          order_index: o.order_index,
        }))
      );
    }

    return NextResponse.json({ ok: true, question: dup });
  }

  if (body?.action === "bulk_import" && Array.isArray(body.rows)) {
    let imported = 0;
    for (const r of body.rows.slice(0, 200)) {
      const parsedRow = questionSchema.safeParse(r);
      if (!parsedRow.success) continue;
      const d = parsedRow.data;
      const { data: qRow } = await db
        .from("questions")
        .insert({
          course_id: d.courseId,
          subject_id: d.subjectId,
          chapter_id: d.chapterId || null,
          topic_id: d.topicId || null,
          question_type: d.questionType,
          difficulty: d.difficulty,
          question_text: d.questionText,
          marks: d.marks,
          negative_marks: d.negativeMarks,
          correct_answer: d.correctAnswer || null,
          explanation: d.explanation || null,
          reference_material: d.referenceMaterial || null,
          source: "csv_import",
          status: d.status,
          created_by: auth.ctx.userId,
        })
        .select("id")
        .single();
      if (qRow && d.options && d.options.length > 0) {
        await db.from("question_options").insert(
          d.options.map((o, i) => ({
            question_id: qRow.id,
            option_label: o.optionLabel,
            option_text: o.optionText,
            is_correct: o.isCorrect,
            order_index: i,
          }))
        );
      }
      if (qRow) imported++;
    }
    return NextResponse.json({ ok: true, imported });
  }

  const parsed = questionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid question data." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const { data: question, error } = await db
    .from("questions")
    .insert({
      course_id: d.courseId,
      subject_id: d.subjectId,
      chapter_id: d.chapterId || null,
      topic_id: d.topicId || null,
      question_type: d.questionType,
      difficulty: d.difficulty,
      question_text: d.questionText,
      image_url: d.imageUrl || null,
      code_snippet: d.codeSnippet || null,
      code_language: d.codeLanguage || null,
      marks: d.marks,
      negative_marks: d.negativeMarks,
      correct_answer: d.correctAnswer || null,
      accepted_answers: d.acceptedAnswers ?? [],
      explanation: d.explanation || null,
      reference_material: d.referenceMaterial || null,
      language: d.language,
      tags: d.tags ?? [],
      source: "manual",
      status: d.status,
      created_by: auth.ctx.userId,
    })
    .select("*")
    .single();

  if (error || !question) {
    return NextResponse.json({ error: error?.message || "Failed to save question." }, { status: 400 });
  }

  if (d.options && d.options.length > 0) {
    await db.from("question_options").insert(
      d.options.map((o, idx) => ({
        question_id: question.id,
        option_label: o.optionLabel,
        option_text: o.optionText,
        is_correct: o.isCorrect,
        order_index: idx,
      }))
    );
  }

  await logAuditEvent({
    actorUserId: auth.ctx.userId,
    actorRole: "admin",
    action: "question.created",
    entityType: "question",
    entityId: question.id,
  });

  return NextResponse.json({ ok: true, question });
}

export async function PATCH(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  if (!body || typeof body.id !== "string") {
    return NextResponse.json({ error: "Question id required." }, { status: 400 });
  }

  const parsed = questionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid question payload." }, { status: 400 });
  }

  const d = parsed.data;
  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();

  const { data: updated, error } = await db
    .from("questions")
    .update({
      course_id: d.courseId,
      subject_id: d.subjectId,
      chapter_id: d.chapterId || null,
      topic_id: d.topicId || null,
      question_type: d.questionType,
      difficulty: d.difficulty,
      question_text: d.questionText,
      image_url: d.imageUrl || null,
      code_snippet: d.codeSnippet || null,
      code_language: d.codeLanguage || null,
      marks: d.marks,
      negative_marks: d.negativeMarks,
      correct_answer: d.correctAnswer || null,
      accepted_answers: d.acceptedAnswers ?? [],
      explanation: d.explanation || null,
      reference_material: d.referenceMaterial || null,
      language: d.language,
      tags: d.tags ?? [],
      status: d.status,
    })
    .eq("id", body.id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  if (d.options) {
    await db.from("question_options").delete().eq("question_id", body.id);
    if (d.options.length > 0) {
      await db.from("question_options").insert(
        d.options.map((o, idx) => ({
          question_id: body.id,
          option_label: o.optionLabel,
          option_text: o.optionText,
          is_correct: o.isCorrect,
          order_index: idx,
        }))
      );
    }
  }

  return NextResponse.json({ ok: true, question: updated });
}

export async function DELETE(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Question id required." }, { status: 400 });

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  const { error } = await db
    .from("questions")
    .update({ deleted_at: new Date().toISOString(), status: "archived" })
    .eq("id", id);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
