import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiAuthContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { logAuditEvent } from "@/lib/audit";

const schema = z.object({
  newPassword: z
    .string()
    .min(8, "Password must be at least 8 characters long.")
    .max(128),
});

export async function POST(request: Request) {
  const auth = await getApiAuthContext();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid password." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.newPassword,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  if (hasAdminSecretKey()) {
    const admin = createAdminClient();
    await admin
      .from("profiles")
      .update({ must_change_password: false })
      .eq("id", auth.ctx.userId);
    await admin.auth.admin.updateUserById(auth.ctx.userId, {
      app_metadata: {
        role: auth.ctx.role,
        must_change_password: false,
      },
    });
  }

  await logAuditEvent({
    actorUserId: auth.ctx.userId,
    actorRole: auth.ctx.role,
    action: "auth.password_changed",
    entityType: "profile",
    entityId: auth.ctx.userId,
  });

  return NextResponse.json({
    ok: true,
    redirectTo:
      auth.ctx.role === "admin" ? "/admin/dashboard" : "/student/dashboard",
  });
}
