import { NextResponse } from "next/server";
import { getApiAuthContext } from "@/lib/auth/session";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { sanitizeFileName, validateFileUpload } from "@/lib/security/upload";
import { createBulkNotifications } from "@/lib/notifications";
import { queueAndSendEmail } from "@/lib/email/mailer";
import { logAuditEvent } from "@/lib/audit";

export async function GET() {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  const { data, error } = await db
    .from("assignments")
    .select("*, courses(id, code, title), subjects(title), assignment_submissions(id, status)")
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ assignments: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const formData = await request.formData();
  const title = String(formData.get("title") || "").trim();
  const description = String(formData.get("description") || "").trim();
  const instructions = String(formData.get("instructions") || "").trim();
  const courseId = String(formData.get("courseId") || "").trim();
  const subjectId = String(formData.get("subjectId") || "").trim() || null;
  const batch = String(formData.get("batch") || "").trim() || null;
  const dueAt = String(formData.get("dueAt") || "").trim();
  const maxMarks = Number(formData.get("maxMarks") || 100);
  const allowResubmission = formData.get("allowResubmission") !== "false";
  const allowLateSubmission = formData.get("allowLateSubmission") === "true";
  const file = formData.get("file") as File | null;

  if (!title || !courseId || !dueAt) {
    return NextResponse.json(
      { error: "Title, course, and deadline are required." },
      { status: 400 }
    );
  }

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  let refPath: string | null = null;
  let refName: string | null = null;

  if (file && file.size > 0) {
    const check = validateFileUpload(file, "submission", 20 * 1024 * 1024);
    if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 });

    const path = `references/${courseId}/${Date.now()}-${sanitizeFileName(file.name)}`;
    const buf = new Uint8Array(await file.arrayBuffer());
    const { error: uploadErr } = await db.storage
      .from("assignment-files")
      .upload(path, buf, { contentType: file.type, upsert: false });

    if (uploadErr) return NextResponse.json({ error: uploadErr.message }, { status: 400 });
    refPath = path;
    refName = file.name;
  }

  const { data: assignment, error } = await db
    .from("assignments")
    .insert({
      title,
      description: description || null,
      instructions: instructions || null,
      course_id: courseId,
      subject_id: subjectId,
      batch,
      due_at: new Date(dueAt).toISOString(),
      max_marks: maxMarks,
      allow_resubmission: allowResubmission,
      allow_late_submission: allowLateSubmission,
      reference_file_path: refPath,
      reference_file_name: refName,
      status: "published",
      created_by: auth.ctx.userId,
    })
    .select("*, courses(code, title)")
    .single();

  if (error || !assignment) {
    return NextResponse.json({ error: error?.message || "Failed to create assignment." }, { status: 400 });
  }

  // Notify enrolled students
  const { data: enrolled } = await db
    .from("enrollments")
    .select("students!inner(user_id, batch, is_active, profiles!inner(email, full_name))")
    .eq("course_id", courseId);

  const targets = (enrolled ?? [])
    .map((e) => e.students as unknown as { user_id: string; batch: string | null; is_active: boolean; profiles: { email: string; full_name: string } })
    .filter((s) => s.is_active && (!batch || s.batch === batch));

  if (targets.length > 0) {
    await createBulkNotifications(
      targets.map((t) => t.user_id),
      {
        title: `New Assignment: ${assignment.title}`,
        message: `Due ${new Date(assignment.due_at).toLocaleString()} (${assignment.max_marks} marks).`,
        category: "assignment",
        link: `/student/assignments/${assignment.id}`,
      }
    );

    const crs = assignment.courses as unknown as { title: string } | null;
    for (const t of targets.slice(0, 40)) {
      await queueAndSendEmail({
        recipientUserId: t.user_id,
        recipientEmail: t.profiles.email,
        eventType: "assignment_published",
        templateKey: "assignment_published",
        variables: {
          student_name: t.profiles.full_name,
          assignment_title: assignment.title,
          course_title: crs?.title || "Course",
          due_date: new Date(assignment.due_at).toLocaleString(),
          max_marks: assignment.max_marks,
          assignment_url: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/student/assignments/${assignment.id}`,
        },
        createdBy: auth.ctx.userId,
      });
    }
  }

  await logAuditEvent({
    actorUserId: auth.ctx.userId,
    actorRole: "admin",
    action: "assignment.created",
    entityType: "assignment",
    entityId: assignment.id,
  });

  return NextResponse.json({ ok: true, assignment });
}

export async function DELETE(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Assignment id required." }, { status: 400 });

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  await db
    .from("assignments")
    .update({ deleted_at: new Date().toISOString(), status: "closed" })
    .eq("id", id);

  return NextResponse.json({ ok: true });
}
