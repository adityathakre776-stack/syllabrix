import { NextResponse } from "next/server";
import { createClient, hasPublicSupabaseEnv } from "@/lib/supabase/server";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { logAuditEvent } from "@/lib/audit";

export async function POST() {
  if (!hasPublicSupabaseEnv()) {
    return NextResponse.json(
      { error: "Supabase credentials are not configured on the server." },
      { status: 503 }
    );
  }
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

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
    return NextResponse.json({ error: "Account is deactivated." }, { status: 403 });
  }

  if (hasAdminSecretKey()) {
    await createAdminClient()
      .from("profiles")
      .update({
        last_login_at: new Date().toISOString(),
        ...(avatarUrl ? { avatar_url: avatarUrl } : {}),
      })
      .eq("id", user.id);
  }

  await logAuditEvent({
    actorUserId: profile.id,
    actorRole: profile.role,
    action: "auth.google_id_token_login",
    entityType: "profile",
    entityId: profile.id,
  });

  const redirectTo = profile.must_change_password
    ? "/change-password"
    : profile.role === "admin"
      ? "/admin/dashboard"
      : "/student/dashboard";

  return NextResponse.json({ ok: true, role: profile.role, redirectTo });
}
