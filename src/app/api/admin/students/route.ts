import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiAuthContext } from "@/lib/auth/session";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { createNotification } from "@/lib/notifications";
import { queueAndSendEmail } from "@/lib/email/mailer";
import { logAuditEvent } from "@/lib/audit";

export function generateTempPassword(length = 12): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$";
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

const createStudentSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  username: z
    .string()
    .trim()
    .min(3)
    .max(50)
    .regex(/^[a-zA-Z0-9_.-]+$/)
    .optional()
    .or(z.literal("")),
  studentIdCode: z.string().trim().max(40).optional().or(z.literal("")),
  enrollmentNumber: z.string().trim().max(60).optional().or(z.literal("")),
  branch: z.string().trim().max(80).optional(),
  semester: z.string().trim().max(40).optional(),
  batch: z.string().trim().max(40).optional(),
  phone: z.string().trim().max(30).optional(),
  guardianEmail: z.string().trim().email().optional().or(z.literal("")),
  temporaryPassword: z.string().min(8).max(100).optional(),
  courseIds: z.array(z.string().uuid()).optional(),
  sendWelcomeEmail: z.boolean().optional(),
});

export async function GET(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim().toLowerCase();
  const batch = (searchParams.get("batch") || "").trim();
  const statusFilter = (searchParams.get("status") || "").trim();
  const courseId = (searchParams.get("courseId") || "").trim();

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();

  let query = db
    .from("students")
    .select(
      "id, user_id, student_id_code, username, enrollment_number, branch, semester, batch, guardian_email, streak_days, total_xp, is_active, created_at, profiles!inner(id, email, full_name, phone, is_active, must_change_password, last_login_at), enrollments(id, course_id, courses(id, code, title))"
    )
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (batch && batch !== "all") {
    query = query.eq("batch", batch);
  }
  if (statusFilter === "active") {
    query = query.eq("is_active", true);
  } else if (statusFilter === "inactive") {
    query = query.eq("is_active", false);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const rows = (data ?? []).filter((row) => {
    if (courseId === "unassigned") {
      if ((row.enrollments ?? []).length > 0) return false;
    } else if (courseId && courseId !== "all") {
      const hasCourse = (row.enrollments ?? []).some((e) => e.course_id === courseId);
      if (!hasCourse) return false;
    }
    if (!q) return true;
    const prof = row.profiles as unknown as { full_name?: string; email?: string };
    return (
      row.student_id_code.toLowerCase().includes(q) ||
      row.username.toLowerCase().includes(q) ||
      (row.enrollment_number || "").toLowerCase().includes(q) ||
      (prof?.full_name || "").toLowerCase().includes(q) ||
      (prof?.email || "").toLowerCase().includes(q)
    );
  });

  return NextResponse.json({ students: rows });
}

export async function POST(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (!hasAdminSecretKey()) {
    return NextResponse.json(
      {
        error:
          "SUPABASE_SECRET_KEY is required on the server to provision student Auth accounts.",
      },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = createStudentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid student payload." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const normalizedEmail = parsed.data.email.toLowerCase();
  const shortHex = crypto.randomBytes(3).toString("hex").toUpperCase();
  const baseHandle = (
    parsed.data.username?.trim() ||
    normalizedEmail.split("@")[0] ||
    parsed.data.fullName
  )
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, "")
    .slice(0, 24);
  const normalizedUsername = parsed.data.username?.trim()
    ? baseHandle
    : `${baseHandle || "stu"}_${shortHex.toLowerCase()}`;
  const tempPassword = parsed.data.temporaryPassword || generateTempPassword(12);
  const generatedCode =
    parsed.data.studentIdCode?.trim() ||
    `SYL-${new Date().getFullYear()}-${shortHex}`;
  const generatedEnrollment =
    parsed.data.enrollmentNumber?.trim() ||
    `ENR-${new Date().getFullYear()}-${shortHex}`;

  // Check uniqueness of username & student_id_code before creating auth user
  const { data: dupCheck } = await admin
    .from("students")
    .select("id")
    .or(`username.eq.${normalizedUsername},student_id_code.eq.${generatedCode}`)
    .maybeSingle();

  if (dupCheck) {
    return NextResponse.json(
      { error: "Username or Student ID already exists." },
      { status: 409 }
    );
  }

  const { data: createdAuth, error: authErr } = await admin.auth.admin.createUser({
    email: normalizedEmail,
    password: tempPassword,
    email_confirm: true,
    app_metadata: { role: "student", must_change_password: true },
    user_metadata: {
      full_name: parsed.data.fullName,
      branch: parsed.data.branch || null,
      semester: parsed.data.semester || null,
      batch: parsed.data.batch || null,
    },
  });

  if (authErr || !createdAuth.user) {
    return NextResponse.json(
      { error: authErr?.message || "Failed to create Auth user." },
      { status: 400 }
    );
  }

  await admin
    .from("profiles")
    .update({
      phone: parsed.data.phone || null,
      must_change_password: true,
    })
    .eq("id", createdAuth.user.id);

  const { data: studentRow, error: studentErr } = await admin
    .from("students")
    .update({
      student_id_code: generatedCode,
      username: normalizedUsername,
      enrollment_number: generatedEnrollment,
      branch: parsed.data.branch || null,
      semester: parsed.data.semester || null,
      batch: parsed.data.batch || null,
      guardian_email: parsed.data.guardianEmail || null,
    })
    .eq("user_id", createdAuth.user.id)
    .select("id, student_id_code, username")
    .single();

  if (studentErr || !studentRow) {
    return NextResponse.json(
      { error: studentErr?.message || "Student profile update failed." },
      { status: 500 }
    );
  }

  if (parsed.data.courseIds && parsed.data.courseIds.length > 0) {
    await admin.from("enrollments").upsert(
      parsed.data.courseIds.map((courseId) => ({
        course_id: courseId,
        student_id: studentRow.id,
        batch: parsed.data.batch || null,
        enrolled_by: auth.ctx.userId,
      })),
      { onConflict: "course_id,student_id" }
    );
  }

  await createNotification({
    userId: createdAuth.user.id,
    title: "Welcome to SYLLABRIX",
    message:
      "Your student account has been created. Please update your temporary password.",
    category: "system",
    link: "/change-password",
  });

  if (parsed.data.sendWelcomeEmail !== false) {
    await queueAndSendEmail({
      recipientUserId: createdAuth.user.id,
      recipientEmail: normalizedEmail,
      eventType: "student_created",
      templateKey: "student_welcome",
      variables: {
        student_name: parsed.data.fullName,
        student_id: studentRow.student_id_code,
        username: studentRow.username,
        email: normalizedEmail,
        temp_password: tempPassword,
      },
      createdBy: auth.ctx.userId,
    });
  }

  await logAuditEvent({
    actorUserId: auth.ctx.userId,
    actorRole: "admin",
    action: "student.created",
    entityType: "student",
    entityId: studentRow.id,
    metadata: {
      studentIdCode: studentRow.student_id_code,
      email: normalizedEmail,
      batch: parsed.data.batch || null,
    },
  });

  return NextResponse.json({
    ok: true,
    student: studentRow,
    temporaryPassword: tempPassword,
  });
}

const bulkAssignSchema = z.object({
  action: z.literal("bulk_assign_course"),
  studentIds: z.array(z.string().uuid()).min(1).max(200),
  courseId: z.string().uuid(),
  replaceExisting: z.boolean().default(false),
});

export async function PATCH(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = bulkAssignSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid bulk course assignment request." },
      { status: 400 }
    );
  }

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  const { studentIds, courseId, replaceExisting } = parsed.data;

  if (replaceExisting) {
    await db.from("enrollments").delete().in("student_id", studentIds);
  }

  const { error } = await db.from("enrollments").upsert(
    studentIds.map((studentId) => ({
      student_id: studentId,
      course_id: courseId,
      status: "active",
      enrolled_by: auth.ctx.userId,
    })),
    { onConflict: "course_id,student_id" }
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await logAuditEvent({
    actorUserId: auth.ctx.userId,
    actorRole: "admin",
    action: "students.bulk_course_assigned",
    entityType: "course",
    entityId: courseId,
    metadata: { studentCount: studentIds.length, replaceExisting },
  });

  return NextResponse.json({ ok: true, assignedCount: studentIds.length });
}
