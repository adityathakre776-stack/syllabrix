import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiAuthContext } from "@/lib/auth/session";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  deliverEmailLogById,
  getSmtpStatus,
  queueAndSendEmail,
} from "@/lib/email/mailer";
import { createBulkNotifications } from "@/lib/notifications";
import { logAuditEvent } from "@/lib/audit";

const sendEmailSchema = z.object({
  mode: z.enum(["individual", "selected", "course", "broadcast"]),
  recipientEmails: z.array(z.string().email()).optional(),
  studentIds: z.array(z.string().uuid()).optional(),
  courseId: z.string().uuid().optional(),
  subject: z.string().trim().min(2).max(200),
  message: z.string().trim().min(2).max(15000),
  alsoNotifyInApp: z.boolean().default(true),
});

export async function GET() {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  const [{ data: logs }, { data: templates }, { data: students }, { data: courses }] =
    await Promise.all([
      db
        .from("email_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100),
      db.from("email_templates").select("*").order("name", { ascending: true }),
      db
        .from("students")
        .select("id, user_id, student_id_code, batch, profiles!inner(email, full_name)")
        .eq("is_active", true)
        .is("deleted_at", null),
      db.from("courses").select("id, code, title").is("deleted_at", null),
    ]);

  return NextResponse.json({
    smtpStatus: getSmtpStatus(),
    logs: logs ?? [],
    templates: templates ?? [],
    students: students ?? [],
    courses: courses ?? [],
  });
}

export async function POST(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (!hasAdminSecretKey()) {
    return NextResponse.json({ error: "SUPABASE_SECRET_KEY required." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const admin = createAdminClient();

  if (body?.action === "retry" && typeof body.emailLogId === "string") {
    const res = await deliverEmailLogById(body.emailLogId);
    return NextResponse.json({ ok: res.status === "sent", result: res });
  }

  if (body?.action === "retry_all_failed") {
    const { data: failed } = await admin
      .from("email_logs")
      .select("id")
      .in("status", ["failed", "queued"])
      .limit(25);
    let sentCount = 0;
    for (const row of failed ?? []) {
      const r = await deliverEmailLogById(row.id);
      if (r.status === "sent") sentCount++;
    }
    return NextResponse.json({ ok: true, retried: failed?.length ?? 0, sent: sentCount });
  }

  const parsed = sendEmailSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid email payload." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const targets: Array<{ userId: string | null; email: string; name: string }> = [];

  if (d.mode === "individual" && d.recipientEmails) {
    for (const email of d.recipientEmails) {
      targets.push({ userId: null, email, name: email });
    }
  } else if (d.mode === "selected" && d.studentIds?.length) {
    const { data: stus } = await admin
      .from("students")
      .select("user_id, profiles!inner(email, full_name)")
      .in("id", d.studentIds);
    for (const s of stus ?? []) {
      const p = s.profiles as unknown as { email: string; full_name: string };
      targets.push({ userId: s.user_id, email: p.email, name: p.full_name });
    }
  } else if (d.mode === "course" && d.courseId) {
    const { data: enrs } = await admin
      .from("enrollments")
      .select("students!inner(user_id, profiles!inner(email, full_name))")
      .eq("course_id", d.courseId);
    for (const e of enrs ?? []) {
      const s = e.students as unknown as {
        user_id: string;
        profiles: { email: string; full_name: string };
      };
      targets.push({ userId: s.user_id, email: s.profiles.email, name: s.profiles.full_name });
    }
  } else if (d.mode === "broadcast") {
    const { data: stus } = await admin
      .from("students")
      .select("user_id, profiles!inner(email, full_name)")
      .eq("is_active", true)
      .is("deleted_at", null);
    for (const s of stus ?? []) {
      const p = s.profiles as unknown as { email: string; full_name: string };
      targets.push({ userId: s.user_id, email: p.email, name: p.full_name });
    }
  }

  if (targets.length === 0) {
    return NextResponse.json({ error: "No matching recipients found." }, { status: 400 });
  }

  let sent = 0;
  let failed = 0;
  const userIdsForNotif: string[] = [];

  for (const t of targets) {
    if (t.userId) userIdsForNotif.push(t.userId);
    const res = await queueAndSendEmail({
      recipientUserId: t.userId,
      recipientEmail: t.email,
      eventType: `admin_${d.mode}`,
      templateKey: "admin_announcement",
      variables: {
        subject: d.subject,
        message: d.message,
      },
      createdBy: auth.ctx.userId,
    });
    if (res.status === "sent") sent++;
    else failed++;
  }

  if (d.alsoNotifyInApp && userIdsForNotif.length > 0) {
    await createBulkNotifications(userIdsForNotif, {
      title: d.subject,
      message: d.message.slice(0, 180),
      category: "announcement",
      link: "/student/notifications",
    });
  }

  await logAuditEvent({
    actorUserId: auth.ctx.userId,
    actorRole: "admin",
    action: "email.dispatched",
    entityType: "email_log",
    metadata: { mode: d.mode, total: targets.length, sent, failed },
  });

  return NextResponse.json({ ok: true, total: targets.length, sent, failed });
}

export async function PATCH(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  if (!body || typeof body.id !== "string") {
    return NextResponse.json({ error: "Template id required." }, { status: 400 });
  }

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  const { error } = await db
    .from("email_templates")
    .update({
      subject: String(body.subject || "").trim(),
      body_html: String(body.bodyHtml || "").trim(),
      is_active: typeof body.isActive === "boolean" ? body.isActive : true,
      updated_by: auth.ctx.userId,
    })
    .eq("id", body.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
