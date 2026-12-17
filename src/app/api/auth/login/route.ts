import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { createClient, hasPublicSupabaseEnv } from "@/lib/supabase/server";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { checkRateLimit } from "@/lib/rate-limit";
import { logAuditEvent } from "@/lib/audit";

const loginSchema = z.object({
  identifier: z.string().trim().min(2).max(180),
  password: z.string().min(1).max(200),
});

export async function POST(request: Request) {
  const hdrs = await headers();
  const ip = hdrs.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const rl = checkRateLimit(`login:${ip}`, 15, 5 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many login attempts. Please wait a few minutes." },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please enter both your email/username and password." },
      { status: 400 }
    );
  }

  if (!hasPublicSupabaseEnv()) {
    const isVercel = process.env.VERCEL === "1" || Boolean(process.env.VERCEL_URL);
    return NextResponse.json(
      {
        error: isVercel
          ? "Supabase environment variables are missing on Vercel. Add NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, and SUPABASE_SECRET_KEY in Vercel -> Project Settings -> Environment Variables, then Redeploy."
          : "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local.",
      },
      { status: 503 }
    );
  }

  let emailToSignIn = parsed.data.identifier;
  if (!emailToSignIn.includes("@")) {
    if (!hasAdminSecretKey()) {
      return NextResponse.json(
        {
          error:
            "Username/ID lookup requires SUPABASE_SECRET_KEY on the server. Add it in Vercel -> Project Settings -> Environment Variables, or sign in with your email address.",
        },
        { status: 400 }
      );
    }
    const admin = createAdminClient();
    const { data: stu } = await admin
      .from("students")
      .select("user_id, profiles!inner(email)")
      .or(
        `username.eq.${emailToSignIn.toLowerCase()},student_id_code.eq.${emailToSignIn.toUpperCase()}`
      )
      .is("deleted_at", null)
      .maybeSingle();

    if (!stu) {
      return NextResponse.json(
        { error: "Invalid credentials. Check your username/email and password." },
        { status: 401 }
      );
    }

    const prof = stu.profiles as unknown as { email: string };
    emailToSignIn = prof.email;
  }

  try {
    const supabase = await createClient();
    const { data: signInData, error: signInError } =
      await supabase.auth.signInWithPassword({
        email: emailToSignIn.toLowerCase(),
        password: parsed.data.password,
      });

    if (signInError || !signInData.user) {
      return NextResponse.json(
        { error: "Invalid credentials. Check your email/username and password." },
        { status: 401 }
      );
    }

    const db = hasAdminSecretKey() ? createAdminClient() : supabase;
    const { data: profile } = await db
      .from("profiles")
      .select("id, role, is_active, must_change_password")
      .eq("id", signInData.user.id)
      .single();

    if (!profile || !profile.is_active) {
      await supabase.auth.signOut();
      return NextResponse.json(
        { error: "Your account is inactive. Please contact your administrator." },
        { status: 403 }
      );
    }

    if (profile.role === "student") {
      const { data: stu } = await db
        .from("students")
        .select("is_active, deleted_at")
        .eq("user_id", profile.id)
        .maybeSingle();
      if (!stu || !stu.is_active || stu.deleted_at) {
        await supabase.auth.signOut();
        return NextResponse.json(
          { error: "Student account is deactivated or archived." },
          { status: 403 }
        );
      }
    }

    if (hasAdminSecretKey()) {
      await createAdminClient()
        .from("profiles")
        .update({ last_login_at: new Date().toISOString() })
        .eq("id", profile.id);
    }

    await logAuditEvent({
      actorUserId: profile.id,
      actorRole: profile.role,
      action: "auth.login",
      entityType: "profile",
      entityId: profile.id,
    });

    const redirectTo = profile.must_change_password
      ? "/change-password"
      : profile.role === "admin"
        ? "/admin/dashboard"
        : "/student/dashboard";

    return NextResponse.json({
      ok: true,
      role: profile.role,
      mustChangePassword: profile.must_change_password,
      redirectTo,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Authentication service error: ${err.message}`
            : "Authentication service error.",
      },
      { status: 500 }
    );
  }
}
