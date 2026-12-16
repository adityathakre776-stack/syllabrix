import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiAuthContext } from "@/lib/auth/session";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { queueAndSendEmail } from "@/lib/email/mailer";
import { logAuditEvent } from "@/lib/audit";

const patchSchema = z.object({
  action: z.enum(["update", "toggle_active", "reset_password", "assign_courses"]),
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(30).optional().nullable(),
  enrollmentNumber: z.string().trim().max(60).optional().nullable(),
  branch: z.string().trim().max(80).optional().nullable(),
  semester: z.string().trim().max(40).optional().nullable(),
  batch: z.string().trim().max(40).optional().nullable(),
  guardianEmail: z.string().trim().email().optional().or(z.literal("")).nullable(),
  isActive: z.boolean().optional(),
  courseIds: z.array(z.string().uuid()).optional(),
});

function genTempPw(len = 12): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$";
  const b = crypto.randomBytes(len);
  return Array.from(b, (byte) => chars[byte % chars.length]).join("");
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const admin = createAdminClient();

  const [
    { data: student },
    { data: attempts },
    { data: submissions },
    { data: achievements },
  ] = await Promise.all([
    admin
      .from("students")
      .select(
        "*, profiles(id, email, full_name, phone, is_active, last_login_at, must_change_password), enrollments(course_id, status, progress_percentage, courses(id, title, code))"
      )
      .eq("id", id)
      .single(),
    admin
      .from("examination_attempts")
      .select(
        "id, status, obtained_marks, total_marks, percentage, passed, submitted_at, correct_count, incorrect_count, time_taken_seconds, examinations(title)"
      )
      .eq("student_id", id)
      .order("created_at", { ascending: false })
      .limit(50),
    admin
      .from("assignment_submissions")
      .select("id, status, marks_obtained, submitted_at, assignments(title, max_marks)")
      .eq("student_id", id)
      .order("submitted_at", { ascending: false })
      .limit(20),
    admin
      .from("student_achievements")
      .select("*")
      .eq("student_id", id)
      .order("earned_at", { ascending: false }),
  ]);

  if (!student) {
    return NextResponse.json({ error: "Student not found." }, { status: 404 });
  }

  return NextResponse.json({
    student,
    attempts: attempts ?? [],
    submissions: submissions ?? [],
    achievements: achievements ?? [],
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  if (!hasAdminSecretKey()) {
    return NextResponse.json({ error: "SUPABASE_SECRET_KEY missing." }, { status: 503 });
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: stu } = await admin
    .from("students")
    .select("id, user_id, batch, profiles!inner(email, full_name)")
    .eq("id", id)
    .is("deleted_at", null)
    .single();

  if (!stu) {
    return NextResponse.json({ error: "Student not found." }, { status: 404 });
  }

  const prof = stu.profiles as unknown as { email: string; full_name: string };

  if (parsed.data.action === "update") {
    if (parsed.data.fullName !== undefined || parsed.data.phone !== undefined) {
      await admin
        .from("profiles")
        .update({
          ...(parsed.data.fullName !== undefined ? { full_name: parsed.data.fullName } : {}),
          ...(parsed.data.phone !== undefined ? { phone: parsed.data.phone } : {}),
        })
        .eq("id", stu.user_id);
    }

    await admin
      .from("students")
      .update({
        enrollment_number: parsed.data.enrollmentNumber ?? null,
        branch: parsed.data.branch ?? null,
        semester: parsed.data.semester ?? null,
        batch: parsed.data.batch ?? null,
        guardian_email: parsed.data.guardianEmail || null,
      })
      .eq("id", id);

    await logAuditEvent({
      actorUserId: auth.ctx.userId,
      actorRole: "admin",
      action: "student.updated",
      entityType: "student",
      entityId: id,
    });

    return NextResponse.json({ ok: true });
  }

  if (parsed.data.action === "toggle_active") {
    const nextActive = Boolean(parsed.data.isActive);
    await admin.from("students").update({ is_active: nextActive }).eq("id", id);
    await admin.from("profiles").update({ is_active: nextActive }).eq("id", stu.user_id);
    await admin.auth.admin.updateUserById(stu.user_id, {
      ban_duration: nextActive ? "none" : "876000h",
    });

    await logAuditEvent({
      actorUserId: auth.ctx.userId,
      actorRole: "admin",
      action: nextActive ? "student.activated" : "student.deactivated",
      entityType: "student",
      entityId: id,
    });

    return NextResponse.json({ ok: true, isActive: nextActive });
  }

  if (parsed.data.action === "reset_password") {
    const tempPassword = genTempPw(12);
    const { error } = await admin.auth.admin.updateUserById(stu.user_id, {
      password: tempPassword,
      app_metadata: { role: "student", must_change_password: true },
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await admin
      .from("profiles")
      .update({ must_change_password: true })
      .eq("id", stu.user_id);

    await queueAndSendEmail({
      recipientUserId: stu.user_id,
      recipientEmail: prof.email,
      eventType: "password_reset_admin",
      templateKey: "password_reset",
      variables: {
        student_name: prof.full_name,
        temp_password: tempPassword,
      },
      createdBy: auth.ctx.userId,
    });

    await logAuditEvent({
      actorUserId: auth.ctx.userId,
      actorRole: "admin",
      action: "student.password_reset",
      entityType: "student",
      entityId: id,
    });

    return NextResponse.json({ ok: true, temporaryPassword: tempPassword });
  }

  if (parsed.data.action === "assign_courses") {
    const courseIds = parsed.data.courseIds ?? [];
    await admin.from("enrollments").delete().eq("student_id", id);
    if (courseIds.length > 0) {
      await admin.from("enrollments").insert(
        courseIds.map((courseId) => ({
          course_id: courseId,
          student_id: id,
          batch: stu.batch,
          enrolled_by: auth.ctx.userId,
        }))
      );
    }

    await logAuditEvent({
      actorUserId: auth.ctx.userId,
      actorRole: "admin",
      action: "student.courses_assigned",
      entityType: "student",
      entityId: id,
      metadata: { courseIds },
    });

    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  if (!hasAdminSecretKey()) {
    return NextResponse.json({ error: "SUPABASE_SECRET_KEY missing." }, { status: 503 });
  }

  const { id } = await context.params;
  const admin = createAdminClient();
  const { data: stu } = await admin
    .from("students")
    .select("id, user_id, student_id_code")
    .eq("id", id)
    .single();

  if (!stu) {
    return NextResponse.json({ error: "Student not found." }, { status: 404 });
  }

  // Soft delete student record to preserve historical results & audit trails
  await admin
    .from("students")
    .update({ is_active: false, deleted_at: new Date().toISOString() })
    .eq("id", id);
  await admin.from("profiles").update({ is_active: false }).eq("id", stu.user_id);
  await admin.auth.admin.updateUserById(stu.user_id, {
    ban_duration: "876000h",
  });

  await logAuditEvent({
    actorUserId: auth.ctx.userId,
    actorRole: "admin",
    action: "student.deleted_soft",
    entityType: "student",
    entityId: id,
    metadata: { studentIdCode: stu.student_id_code },
  });

  return NextResponse.json({ ok: true });
}
