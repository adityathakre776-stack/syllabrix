import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { logAuditEvent } from "@/lib/audit";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next");

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
  }

  const user = data.user;
  const db = hasAdminSecretKey() ? createAdminClient() : supabase;

  const meta = (user.user_metadata || {}) as {
    full_name?: string;
    name?: string;
    avatar_url?: string;
    picture?: string;
  };
  const resolvedName =
    meta.full_name?.trim() ||
    meta.name?.trim() ||
    (user.email ? user.email.split("@")[0] : "Student");
  const avatarUrl = meta.avatar_url || meta.picture || null;

  // Ensure profile + student row exist cleanly (even if OAuth skipped metadata)
  let { data: profile } = await db
    .from("profiles")
    .select("id, role, is_active, must_change_password")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile && hasAdminSecretKey()) {
    const admin = createAdminClient();
    const assignedRole =
      (user.app_metadata as { role?: string } | undefined)?.role === "admin"
        ? "admin"
        : "student";

    await admin.from("profiles").upsert(
      {
        id: user.id,
        email: (user.email || "").toLowerCase(),
        full_name: resolvedName,
        role: assignedRole,
        avatar_url: avatarUrl,
        is_active: true,
        must_change_password: false,
      },
      { onConflict: "id" }
    );

    if (assignedRole === "student") {
      const year = new Date().getFullYear();
      const shortHex = user.id.replace(/-/g, "").slice(0, 6).toUpperCase();
      const baseUsername = (user.email?.split("@")[0] || "student")
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, "")
        .slice(0, 18);

      const { data: existingStu } = await admin
        .from("students")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (!existingStu) {
        await admin.from("students").insert({
          user_id: user.id,
          student_id_code: `SYL-${year}-${shortHex}`,
          username: `${baseUsername}_${shortHex.toLowerCase()}`,
          is_active: true,
        });
      }
    }

    const { data: reloaded } = await admin
      .from("profiles")
      .select("id, role, is_active, must_change_password")
      .eq("id", user.id)
      .maybeSingle();
    profile = reloaded;
  }

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    return NextResponse.redirect(`${origin}/login?error=account_inactive`);
  }

  if (hasAdminSecretKey()) {
    const admin = createAdminClient();
    await admin
      .from("profiles")
      .update({
        last_login_at: new Date().toISOString(),
        ...(avatarUrl ? { avatar_url: avatarUrl } : {}),
      })
      .eq("id", user.id);

    if (profile.role === "student") {
      const { data: stu } = await admin
        .from("students")
        .select("id, is_active, deleted_at")
        .eq("user_id", user.id)
        .maybeSingle();

      if (!stu) {
        const year = new Date().getFullYear();
        const shortHex = user.id.replace(/-/g, "").slice(0, 6).toUpperCase();
        const baseUsername = (user.email?.split("@")[0] || "student")
          .toLowerCase()
          .replace(/[^a-z0-9_]/g, "")
          .slice(0, 18);
        await admin.from("students").insert({
          user_id: user.id,
          student_id_code: `SYL-${year}-${shortHex}`,
          username: `${baseUsername}_${shortHex.toLowerCase()}`,
          is_active: true,
        });
      } else if (!stu.is_active || stu.deleted_at) {
        await supabase.auth.signOut();
        return NextResponse.redirect(`${origin}/login?error=account_inactive`);
      }
    }
  }

  await logAuditEvent({
    actorUserId: profile.id,
    actorRole: profile.role,
    action: "auth.oauth_login",
    entityType: "profile",
    entityId: profile.id,
    metadata: { provider: "google" },
  });

  if (profile.must_change_password) {
    return NextResponse.redirect(`${origin}/change-password`);
  }

  const defaultDestination =
    profile.role === "admin" ? "/admin/dashboard" : "/student/dashboard";
  const destination =
    next && next.startsWith("/") && !next.startsWith("//")
      ? next
      : defaultDestination;

  return NextResponse.redirect(`${origin}${destination}`);
}
