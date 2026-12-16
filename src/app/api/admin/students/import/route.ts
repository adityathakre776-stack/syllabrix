import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiAuthContext } from "@/lib/auth/session";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { queueAndSendEmail } from "@/lib/email/mailer";
import { logAuditEvent } from "@/lib/audit";

const rowSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  username: z.string().trim().min(3).max(50).optional(),
  studentIdCode: z.string().trim().max(40).optional(),
  enrollmentNumber: z.string().trim().max(60).optional(),
  branch: z.string().trim().max(80).optional(),
  semester: z.string().trim().max(40).optional(),
  batch: z.string().trim().max(40).optional(),
});

const bulkSchema = z.object({
  rows: z.array(rowSchema).min(1).max(200),
  sendEmails: z.boolean().optional(),
  courseIds: z.array(z.string().uuid()).optional(),
});

function genTempPassword(length = 12): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$";
  const b = crypto.randomBytes(length);
  return Array.from(b, (byte) => chars[byte % chars.length]).join("");
}

export async function POST(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  if (!hasAdminSecretKey()) {
    return NextResponse.json({ error: "SUPABASE_SECRET_KEY missing." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const parsed = bulkSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid CSV payload." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const createdAccounts: Array<{
    fullName: string;
    email: string;
    username: string;
    studentIdCode: string;
    temporaryPassword: string;
  }> = [];
  const errors: Array<{ email: string; error: string }> = [];

  for (const row of parsed.data.rows) {
    try {
      const email = row.email.toLowerCase();
      const username = (
        row.username ||
        `${email.split("@")[0].replace(/[^a-zA-Z0-9_]/g, "")}_${crypto
          .randomBytes(2)
          .toString("hex")}`
      ).toLowerCase();
      const studentIdCode =
        row.studentIdCode?.trim() ||
        `SYL-${new Date().getFullYear()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
      const tempPassword = genTempPassword(12);

      const { data: authRes, error: authErr } = await admin.auth.admin.createUser({
        email,
        password: tempPassword,
        email_confirm: true,
        app_metadata: { role: "student", must_change_password: true },
        user_metadata: {
          full_name: row.fullName,
          branch: row.branch || null,
          semester: row.semester || null,
          batch: row.batch || null,
        },
      });

      if (authErr || !authRes.user) {
        errors.push({ email, error: authErr?.message || "Auth creation failed" });
        continue;
      }

      await admin
        .from("profiles")
        .update({ must_change_password: true })
        .eq("id", authRes.user.id);

      const { data: stu } = await admin
        .from("students")
        .update({
          student_id_code: studentIdCode,
          username,
          enrollment_number: row.enrollmentNumber || null,
          branch: row.branch || null,
          semester: row.semester || null,
          batch: row.batch || null,
        })
        .eq("user_id", authRes.user.id)
        .select("id")
        .single();

      if (stu && parsed.data.courseIds && parsed.data.courseIds.length > 0) {
        await admin.from("enrollments").upsert(
          parsed.data.courseIds.map((courseId) => ({
            course_id: courseId,
            student_id: stu.id,
            batch: row.batch || null,
            enrolled_by: auth.ctx.userId,
          })),
          { onConflict: "course_id,student_id" }
        );
      }

      if (parsed.data.sendEmails) {
        await queueAndSendEmail({
          recipientUserId: authRes.user.id,
          recipientEmail: email,
          eventType: "student_bulk_import",
          templateKey: "student_welcome",
          variables: {
            student_name: row.fullName,
            student_id: studentIdCode,
            username,
            email,
            temp_password: tempPassword,
          },
          createdBy: auth.ctx.userId,
        });
      }

      createdAccounts.push({
        fullName: row.fullName,
        email,
        username,
        studentIdCode,
        temporaryPassword: tempPassword,
      });
    } catch (err) {
      errors.push({
        email: row.email,
        error: err instanceof Error ? err.message : "Unknown error",
      });
    }
  }

  await logAuditEvent({
    actorUserId: auth.ctx.userId,
    actorRole: "admin",
    action: "student.bulk_imported",
    entityType: "student",
    metadata: {
      importedCount: createdAccounts.length,
      errorCount: errors.length,
    },
  });

  return NextResponse.json({
    ok: true,
    imported: createdAccounts,
    errors,
  });
}
