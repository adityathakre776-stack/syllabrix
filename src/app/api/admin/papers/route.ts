import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiAuthContext } from "@/lib/auth/session";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const paperSchema = z.object({
  title: z.string().trim().min(2).max(200),
  institutionName: z.string().trim().min(2).max(160).default("SYLLABRIX Institute"),
  courseId: z.string().uuid(),
  subjectId: z.string().uuid(),
  paperCode: z.string().trim().max(40).optional().nullable(),
  setLabel: z.string().trim().max(20).default("Set A"),
  examDate: z.string().optional().nullable(),
  durationMinutes: z.number().int().min(5).max(600).default(90),
  totalMarks: z.number().positive().max(1000).default(100),
  instructions: z.string().max(4000).optional().nullable(),
  status: z.enum(["draft", "published", "archived"]).default("published"),
  questions: z
    .array(
      z.object({
        questionId: z.string().uuid(),
        sectionTitle: z.string().default("Section A"),
        orderIndex: z.number().int().min(0),
        marksOverride: z.number().positive().optional().nullable(),
      })
    )
    .min(1),
});

export async function GET() {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  const { data, error } = await db
    .from("question_papers")
    .select(
      "*, courses(id, code, title), subjects(id, code, title), paper_questions(id, section_title, order_index, marks_override, questions(*, question_options(*)))"
    )
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ papers: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();

  if (body?.action === "generate_set" && typeof body.sourcePaperId === "string") {
    const { data: src } = await db
      .from("question_papers")
      .select("*, paper_questions(*)")
      .eq("id", body.sourcePaperId)
      .single();

    if (!src) return NextResponse.json({ error: "Source paper not found." }, { status: 404 });
    const nextSetLabel = String(body.setLabel || "Set B");

    const { data: newPaper, error: err } = await db
      .from("question_papers")
      .insert({
        title: `${src.title} (${nextSetLabel})`,
        institution_name: src.institution_name,
        course_id: src.course_id,
        subject_id: src.subject_id,
        paper_code: src.paper_code,
        set_label: nextSetLabel,
        exam_date: src.exam_date,
        duration_minutes: src.duration_minutes,
        total_marks: src.total_marks,
        instructions: src.instructions,
        status: src.status,
        created_by: auth.ctx.userId,
      })
      .select("*")
      .single();

    if (err || !newPaper) {
      return NextResponse.json({ error: err?.message || "Set generation failed." }, { status: 400 });
    }

    const items = [...((src.paper_questions ?? []) as Array<{
      question_id: string;
      section_title: string;
      marks_override: number | null;
    }>)].sort(() => Math.random() - 0.5);

    if (items.length > 0) {
      await db.from("paper_questions").insert(
        items.map((pq, idx) => ({
          paper_id: newPaper.id,
          question_id: pq.question_id,
          section_title: pq.section_title,
          order_index: idx,
          marks_override: pq.marks_override,
        }))
      );
    }

    return NextResponse.json({ ok: true, paper: newPaper });
  }

  const parsed = paperSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid paper payload." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const { data: paper, error } = await db
    .from("question_papers")
    .insert({
      title: d.title,
      institution_name: d.institutionName,
      course_id: d.courseId,
      subject_id: d.subjectId,
      paper_code: d.paperCode || null,
      set_label: d.setLabel,
      exam_date: d.examDate || null,
      duration_minutes: d.durationMinutes,
      total_marks: d.totalMarks,
      instructions: d.instructions || null,
      status: d.status,
      created_by: auth.ctx.userId,
    })
    .select("*")
    .single();

  if (error || !paper) {
    return NextResponse.json({ error: error?.message || "Failed to save paper." }, { status: 400 });
  }

  await db.from("paper_questions").insert(
    d.questions.map((q) => ({
      paper_id: paper.id,
      question_id: q.questionId,
      section_title: q.sectionTitle,
      order_index: q.orderIndex,
      marks_override: q.marksOverride ?? null,
    }))
  );

  return NextResponse.json({ ok: true, paper });
}

export async function DELETE(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Paper id required." }, { status: 400 });

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  await db
    .from("question_papers")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id);

  return NextResponse.json({ ok: true });
}
