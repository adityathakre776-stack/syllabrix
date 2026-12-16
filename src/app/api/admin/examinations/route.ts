import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiAuthContext } from "@/lib/auth/session";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { createBulkNotifications } from "@/lib/notifications";
import { queueAndSendEmail } from "@/lib/email/mailer";
import { logAuditEvent } from "@/lib/audit";

const examSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().max(4000).optional().nullable(),
  courseId: z.string().uuid(),
  subjectId: z.string().uuid().optional().nullable(),
  paperId: z.string().uuid().optional().nullable(),
  semester: z.string().max(40).optional().nullable(),
  batch: z.string().max(40).optional().nullable(),
  startsAt: z.string(),
  endsAt: z.string(),
  durationMinutes: z.number().int().min(1).max(600),
  totalMarks: z.number().positive(),
  passingMarks: z.number().min(0),
  negativeMarkingEnabled: z.boolean().default(false),
  randomizeQuestions: z.boolean().default(false),
  randomizeOptions: z.boolean().default(false),
  maxAttempts: z.number().int().min(1).max(20).default(1),
  resultVisibility: z.enum(["instant", "after_end", "manual_approval"]).default("instant"),
  instructions: z.string().max(4000).optional().nullable(),
  status: z.enum(["draft", "scheduled", "active", "completed", "archived"]).default("scheduled"),
  questionIds: z.array(z.string().uuid()).optional(),
  assignedStudentIds: z.array(z.string().uuid()).optional(),
  assignedBatches: z.array(z.string().trim()).optional(),
});

export async function GET() {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  const { data, error } = await db
    .from("examinations")
    .select(
      "*, courses(id, code, title), subjects(id, code, title), examination_questions(id, question_id, order_index), examination_assignments(id, student_id, batch), examination_attempts(id, status)"
    )
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ examinations: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();

  if (body?.action === "duplicate" && typeof body.id === "string") {
    const { data: src } = await db
      .from("examinations")
      .select("*, examination_questions(*), examination_assignments(*)")
      .eq("id", body.id)
      .single();
    if (!src) return NextResponse.json({ error: "Examination not found." }, { status: 404 });

    const { data: dup, error: err } = await db
      .from("examinations")
      .insert({
        title: `${src.title} (Copy)`,
        description: src.description,
        course_id: src.course_id,
        subject_id: src.subject_id,
        paper_id: src.paper_id,
        semester: src.semester,
        batch: src.batch,
        starts_at: src.starts_at,
        ends_at: src.ends_at,
        duration_minutes: src.duration_minutes,
        total_marks: src.total_marks,
        passing_marks: src.passing_marks,
        negative_marking_enabled: src.negative_marking_enabled,
        randomize_questions: src.randomize_questions,
        randomize_options: src.randomize_options,
        max_attempts: src.max_attempts,
        result_visibility: src.result_visibility,
        instructions: src.instructions,
        status: "draft",
        created_by: auth.ctx.userId,
      })
      .select("*")
      .single();

    if (err || !dup) return NextResponse.json({ error: err?.message || "Duplicate failed." }, { status: 400 });

    const eqs = (src.examination_questions ?? []) as Array<{
      question_id: string;
      order_index: number;
      marks_override: number | null;
    }>;
    if (eqs.length > 0) {
      await db.from("examination_questions").insert(
        eqs.map((q) => ({
          examination_id: dup.id,
          question_id: q.question_id,
          order_index: q.order_index,
          marks_override: q.marks_override,
        }))
      );
    }

    return NextResponse.json({ ok: true, examination: dup });
  }

  const parsed = examSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid examination data." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  let resolvedQuestionIds = d.questionIds ?? [];

  if (d.paperId && resolvedQuestionIds.length === 0) {
    const { data: pqs } = await db
      .from("paper_questions")
      .select("question_id, order_index")
      .eq("paper_id", d.paperId)
      .order("order_index", { ascending: true });
    resolvedQuestionIds = (pqs ?? []).map((p) => p.question_id);
  }

  if (resolvedQuestionIds.length === 0) {
    return NextResponse.json(
      { error: "Select at least one question or link a Question Paper." },
      { status: 400 }
    );
  }

  const { data: exam, error } = await db
    .from("examinations")
    .insert({
      title: d.title,
      description: d.description || null,
      course_id: d.courseId,
      subject_id: d.subjectId || null,
      paper_id: d.paperId || null,
      semester: d.semester || null,
      batch: d.batch || null,
      starts_at: new Date(d.startsAt).toISOString(),
      ends_at: new Date(d.endsAt).toISOString(),
      duration_minutes: d.durationMinutes,
      total_marks: d.totalMarks,
      passing_marks: d.passingMarks,
      negative_marking_enabled: d.negativeMarkingEnabled,
      randomize_questions: d.randomizeQuestions,
      randomize_options: d.randomizeOptions,
      max_attempts: d.maxAttempts,
      result_visibility: d.resultVisibility,
      results_published: d.resultVisibility === "instant",
      instructions: d.instructions || null,
      status: d.status,
      created_by: auth.ctx.userId,
    })
    .select("*")
    .single();

  if (error || !exam) {
    return NextResponse.json({ error: error?.message || "Failed to create exam." }, { status: 400 });
  }

  await db.from("examination_questions").insert(
    resolvedQuestionIds.map((qId, idx) => ({
      examination_id: exam.id,
      question_id: qId,
      order_index: idx,
    }))
  );

  const assignmentRows: Array<{
    examination_id: string;
    student_id?: string;
    batch?: string;
    assigned_by: string;
  }> = [];

  for (const sid of d.assignedStudentIds ?? []) {
    assignmentRows.push({
      examination_id: exam.id,
      student_id: sid,
      assigned_by: auth.ctx.userId,
    });
  }
  for (const b of d.assignedBatches ?? []) {
    if (b) {
      assignmentRows.push({
        examination_id: exam.id,
        batch: b,
        assigned_by: auth.ctx.userId,
      });
    }
  }
  if (assignmentRows.length > 0) {
    await db.from("examination_assignments").insert(assignmentRows);
  }

  // Notify targeted students if exam is scheduled or active
  if (exam.status === "scheduled" || exam.status === "active") {
    const targetStudents = await resolveTargetStudents(db, exam.id, d.courseId, d.batch || null);
    if (targetStudents.length > 0) {
      await createBulkNotifications(
        targetStudents.map((s) => s.userId),
        {
          title: `New Examination: ${exam.title}`,
          message: `Scheduled for ${new Date(exam.starts_at).toLocaleString()} (${exam.duration_minutes} mins).`,
          category: "examination",
          link: "/student/examinations",
        }
      );

      for (const st of targetStudents.slice(0, 50)) {
        await queueAndSendEmail({
          recipientUserId: st.userId,
          recipientEmail: st.email,
          eventType: "exam_announcement",
          templateKey: "exam_announcement",
          variables: {
            student_name: st.fullName,
            exam_title: exam.title,
            starts_at: new Date(exam.starts_at).toLocaleString(),
            ends_at: new Date(exam.ends_at).toLocaleString(),
            duration_minutes: exam.duration_minutes,
            total_marks: exam.total_marks,
            exam_url: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/student/examinations`,
          },
          createdBy: auth.ctx.userId,
        });
      }
    }
  }

  await logAuditEvent({
    actorUserId: auth.ctx.userId,
    actorRole: "admin",
    action: "examination.created",
    entityType: "examination",
    entityId: exam.id,
    metadata: { title: exam.title, status: exam.status },
  });

  return NextResponse.json({ ok: true, examination: exam });
}

async function resolveTargetStudents(
  db: ReturnType<typeof createAdminClient>,
  examId: string,
  courseId: string,
  batch: string | null
) {
  const { data: assignments } = await db
    .from("examination_assignments")
    .select("student_id, batch")
    .eq("examination_id", examId);

  const list: Array<{ userId: string; email: string; fullName: string }> = [];
  const seen = new Set<string>();

  if (assignments && assignments.length > 0) {
    const ids = assignments.map((a) => a.student_id).filter(Boolean) as string[];
    const batches = assignments.map((a) => a.batch).filter(Boolean) as string[];

    if (ids.length > 0) {
      const { data: stus } = await db
        .from("students")
        .select("user_id, profiles!inner(email, full_name)")
        .in("id", ids)
        .eq("is_active", true);
      (stus ?? []).forEach((s) => {
        const p = s.profiles as unknown as { email: string; full_name: string };
        if (!seen.has(s.user_id)) {
          seen.add(s.user_id);
          list.push({ userId: s.user_id, email: p.email, fullName: p.full_name });
        }
      });
    }

    if (batches.length > 0) {
      const { data: stus } = await db
        .from("students")
        .select("user_id, profiles!inner(email, full_name)")
        .in("batch", batches)
        .eq("is_active", true);
      (stus ?? []).forEach((s) => {
        const p = s.profiles as unknown as { email: string; full_name: string };
        if (!seen.has(s.user_id)) {
          seen.add(s.user_id);
          list.push({ userId: s.user_id, email: p.email, fullName: p.full_name });
        }
      });
    }
    return list;
  }

  const stuQuery = db
    .from("enrollments")
    .select("students!inner(user_id, batch, is_active, profiles!inner(email, full_name))")
    .eq("course_id", courseId);

  const { data: enrolled } = await stuQuery;
  (enrolled ?? []).forEach((e) => {
    const s = e.students as unknown as {
      user_id: string;
      batch: string | null;
      is_active: boolean;
      profiles: { email: string; full_name: string };
    };
    if (!s.is_active) return;
    if (batch && s.batch !== batch) return;
    if (!seen.has(s.user_id)) {
      seen.add(s.user_id);
      list.push({
        userId: s.user_id,
        email: s.profiles.email,
        fullName: s.profiles.full_name,
      });
    }
  });
  return list;
}

export async function PATCH(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  if (!body || typeof body.id !== "string") {
    return NextResponse.json({ error: "Examination id required." }, { status: 400 });
  }

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();

  if (body.action === "update_assignments") {
    const studentIds = Array.isArray(body.assignedStudentIds)
      ? (body.assignedStudentIds as string[])
      : [];
    const batches = Array.isArray(body.assignedBatches)
      ? (body.assignedBatches as string[]).filter(Boolean)
      : [];

    const { error: delErr } = await db
      .from("examination_assignments")
      .delete()
      .eq("examination_id", body.id);
    if (delErr) {
      return NextResponse.json({ error: delErr.message }, { status: 400 });
    }

    const rows: Array<{
      examination_id: string;
      student_id?: string;
      batch?: string;
      assigned_by: string;
    }> = [];
    for (const sid of studentIds) {
      rows.push({
        examination_id: body.id,
        student_id: sid,
        assigned_by: auth.ctx.userId,
      });
    }
    for (const b of batches) {
      rows.push({
        examination_id: body.id,
        batch: b,
        assigned_by: auth.ctx.userId,
      });
    }

    if (rows.length > 0) {
      const { error: insErr } = await db.from("examination_assignments").insert(rows);
      if (insErr) {
        return NextResponse.json({ error: insErr.message }, { status: 400 });
      }
    }

    const { data: exam } = await db
      .from("examinations")
      .select("id, title, course_id, starts_at, duration_minutes, status")
      .eq("id", body.id)
      .single();

    if (exam && (exam.status === "scheduled" || exam.status === "active")) {
      const targetStudents = await resolveTargetStudents(db, exam.id, exam.course_id, null);
      if (targetStudents.length > 0) {
        await createBulkNotifications(
          targetStudents.map((s) => s.userId),
          {
            title: `Test Assigned: ${exam.title}`,
            message: `Assigned to you (${exam.duration_minutes} mins). Open Examinations to view details.`,
            category: "examination",
            link: "/student/examinations",
          }
        );
      }
    }

    await logAuditEvent({
      actorUserId: auth.ctx.userId,
      actorRole: "admin",
      action: "examination.assignments_updated",
      entityType: "examination",
      entityId: body.id,
      metadata: { studentCount: studentIds.length, batchCount: batches.length },
    });

    return NextResponse.json({ ok: true });
  }

  if (body.action === "publish_results") {
    const { data: exam } = await db
      .from("examinations")
      .update({ results_published: true })
      .eq("id", body.id)
      .select("id, title")
      .single();

    const { data: attempts } = await db
      .from("examination_attempts")
      .select("id, obtained_marks, total_marks, percentage, passed, students!inner(user_id, profiles!inner(email, full_name))")
      .eq("examination_id", body.id)
      .in("status", ["evaluated", "submitted", "auto_submitted"]);

    for (const att of attempts ?? []) {
      const stu = att.students as unknown as {
        user_id: string;
        profiles: { email: string; full_name: string };
      };
      await createBulkNotifications([stu.user_id], {
        title: `Result Published: ${exam?.title || "Examination"}`,
        message: `You scored ${att.obtained_marks}/${att.total_marks} (${att.percentage}%).`,
        category: "result",
        link: "/student/results",
      });
      await queueAndSendEmail({
        recipientUserId: stu.user_id,
        recipientEmail: stu.profiles.email,
        eventType: "result_published",
        templateKey: "result_published",
        variables: {
          student_name: stu.profiles.full_name,
          exam_title: exam?.title || "Examination",
          obtained_marks: att.obtained_marks,
          total_marks: att.total_marks,
          percentage: att.percentage,
          result_status: att.passed ? "Passed" : "Needs Review",
          result_url: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/student/results`,
        },
        createdBy: auth.ctx.userId,
      });
    }

    return NextResponse.json({ ok: true });
  }

  const { data, error } = await db
    .from("examinations")
    .update({
      ...(body.status ? { status: body.status } : {}),
      ...(typeof body.resultsPublished === "boolean"
        ? { results_published: body.resultsPublished }
        : {}),
    })
    .eq("id", body.id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, examination: data });
}

export async function DELETE(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Examination id required." }, { status: 400 });

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  await db
    .from("examinations")
    .update({ deleted_at: new Date().toISOString(), status: "archived" })
    .eq("id", id);

  return NextResponse.json({ ok: true });
}
