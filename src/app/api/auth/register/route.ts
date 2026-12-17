import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { createClient, hasPublicSupabaseEnv } from "@/lib/supabase/server";
import {
  createAdminClient,
  createEphemeralPublicClient,
  hasAdminSecretKey,
} from "@/lib/supabase/admin";
import { checkRateLimit } from "@/lib/rate-limit";
import { createNotification } from "@/lib/notifications";
import { queueAndSendEmail } from "@/lib/email/mailer";
import { logAuditEvent } from "@/lib/audit";

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  username: z
    .string()
    .trim()
    .min(3)
    .max(40)
    .regex(/^[a-zA-Z0-9_.-]+$/, "Username may only contain letters, numbers, ., _, -"),
  password: z.string().min(8).max(128),
  courseId: z.string().uuid().optional().or(z.literal("")),
  branch: z.string().trim().max(80).optional(),
  semester: z.string().trim().max(40).optional(),
  batch: z.string().trim().max(40).optional(),
});

export async function GET() {
  if (!hasPublicSupabaseEnv()) {
    return NextResponse.json({
      registrationEnabled: true,
      courses: [],
      configMissing: true,
    });
  }

  try {
    const supabase = await createClient();
  const db = hasAdminSecretKey() ? createAdminClient() : supabase;

  const [{ data: regSetting }, { data: courses }] = await Promise.all([
    db
      .from("system_settings")
      .select("value")
      .eq("key", "allow_student_registration")
      .maybeSingle(),
    db
      .from("courses")
      .select("id, code, title")
      .is("deleted_at", null)
      .eq("is_published", true)
      .order("title"),
  ]);

  const registrationEnabled =
    regSetting?.value === undefined
      ? true
      : regSetting.value === true || regSetting.value === "true";

    return NextResponse.json({
      registrationEnabled,
      courses: courses ?? [],
    });
  } catch {
    return NextResponse.json({
      registrationEnabled: true,
      courses: [],
    });
  }
}

export async function POST(request: Request) {
  if (!hasPublicSupabaseEnv()) {
    const isVercel = process.env.VERCEL === "1" || Boolean(process.env.VERCEL_URL);
    return NextResponse.json(
      {
        error: isVercel
          ? "Supabase environment variables are not configured on Vercel yet. Add NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, and SUPABASE_SECRET_KEY in Vercel -> Project Settings -> Environment Variables and redeploy."
          : "Missing Supabase credentials in .env.local.",
      },
      { status: 503 }
    );
  }
  const hdrs = await headers();
  const ip = hdrs.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const rl = checkRateLimit(`register:${ip}`, 8, 15 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please try again later." },
      { status: 429 }
    );
  }

  const supabase = await createClient();
  const db = hasAdminSecretKey() ? createAdminClient() : supabase;

  const { data: regSetting } = await db
    .from("system_settings")
    .select("value")
    .eq("key", "allow_student_registration")
    .maybeSingle();

  const allowed = regSetting?.value === true || regSetting?.value === "true";
  if (!allowed) {
    return NextResponse.json(
      {
        error:
          "Public student self-registration is currently disabled by the administrator.",
      },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid registration details." },
      { status: 400 }
    );
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const normalizedUsername = parsed.data.username.toLowerCase();

  if (hasAdminSecretKey()) {
    const admin = createAdminClient();
    const { data: existingUsername } = await admin
      .from("students")
      .select("id")
      .eq("username", normalizedUsername)
      .maybeSingle();

    if (existingUsername) {
      return NextResponse.json(
        { error: "That username is already taken. Please choose another." },
        { status: 409 }
      );
    }

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email: normalizedEmail,
      password: parsed.data.password,
      email_confirm: true,
      app_metadata: { role: "student", must_change_password: false },
      user_metadata: {
        full_name: parsed.data.fullName,
        branch: parsed.data.branch || null,
        semester: parsed.data.semester || null,
        batch: parsed.data.batch || null,
      },
    });

    if (createError || !created.user) {
      return NextResponse.json(
        { error: createError?.message || "Unable to register student account." },
        { status: 400 }
      );
    }

    const { data: studentRow } = await admin
      .from("students")
      .update({
        username: normalizedUsername,
        branch: parsed.data.branch || null,
        semester: parsed.data.semester || null,
        batch: parsed.data.batch || null,
      })
      .eq("user_id", created.user.id)
      .select("id, student_id_code")
      .single();

    if (studentRow && parsed.data.courseId) {
      await admin.from("enrollments").upsert(
        {
          student_id: studentRow.id,
          course_id: parsed.data.courseId,
          status: "active",
        },
        { onConflict: "student_id,course_id" }
      );
    }

    await Promise.allSettled([
      createNotification({
        userId: created.user.id,
        title: "Welcome to SYLLABRIX",
        message: "Your student account is active. View your assigned tests and assignments!",
        category: "system",
        link: "/student/dashboard",
      }),
      queueAndSendEmail({
        recipientUserId: created.user.id,
        recipientEmail: normalizedEmail,
        eventType: "student_registration",
        templateKey: "student_welcome",
        variables: {
          student_name: parsed.data.fullName,
          student_id: studentRow?.student_id_code || "Pending",
          username: normalizedUsername,
          email: normalizedEmail,
          temp_password: "(Set during registration)",
        },
      }),
      logAuditEvent({
        actorUserId: created.user.id,
        actorRole: "student",
        action: "student.self_registered",
        entityType: "student",
        entityId: created.user.id,
      }),
    ]);

    return NextResponse.json({ ok: true, requiresEmailConfirm: false });
  }

  // Fallback without SUPABASE_SECRET_KEY
  const publicClient = createEphemeralPublicClient();
  const { data: signUpData, error: signUpError } = await publicClient.auth.signUp({
    email: normalizedEmail,
    password: parsed.data.password,
    options: {
      data: {
        full_name: parsed.data.fullName,
        branch: parsed.data.branch || null,
        semester: parsed.data.semester || null,
        batch: parsed.data.batch || null,
      },
    },
  });

  if (signUpError) {
    return NextResponse.json({ error: signUpError.message }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    requiresEmailConfirm: !signUpData.session,
  });
}
