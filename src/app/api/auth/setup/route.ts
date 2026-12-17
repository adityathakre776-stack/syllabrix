import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { hasPublicSupabaseEnv } from "@/lib/supabase/server";
import { logAuditEvent } from "@/lib/audit";

const setupSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  password: z.string().min(10, "Admin password must be at least 10 characters.").max(128),
  department: z.string().trim().max(100).optional(),
  bootstrapSecret: z.string().optional(),
});

export async function GET() {
  const isVercel = process.env.VERCEL === "1" || Boolean(process.env.VERCEL_URL);
  const publicEnvOk = hasPublicSupabaseEnv();

  if (!hasAdminSecretKey()) {
    return NextResponse.json({
      setupRequired: true,
      supabaseConfigured: publicEnvOk,
      secretKeyConfigured: false,
      isVercel,
      requiresBootstrapSecret: Boolean(process.env.ADMIN_BOOTSTRAP_SECRET),
    });
  }

  try {
    const admin = createAdminClient();
    const { count } = await admin
      .from("admin_users")
      .select("id", { count: "exact", head: true });

    return NextResponse.json({
      setupRequired: (count ?? 0) === 0,
      supabaseConfigured: publicEnvOk,
      secretKeyConfigured: true,
      isVercel,
      requiresBootstrapSecret: Boolean(process.env.ADMIN_BOOTSTRAP_SECRET),
    });
  } catch {
    return NextResponse.json({
      setupRequired: true,
      supabaseConfigured: publicEnvOk,
      secretKeyConfigured: false,
      isVercel,
      requiresBootstrapSecret: Boolean(process.env.ADMIN_BOOTSTRAP_SECRET),
    });
  }
}

export async function POST(request: Request) {
  const isVercel = process.env.VERCEL === "1" || Boolean(process.env.VERCEL_URL);
  if (!hasAdminSecretKey()) {
    return NextResponse.json(
      {
        error: isVercel
          ? "SUPABASE_SECRET_KEY (and NEXT_PUBLIC_SUPABASE_URL) must be added in Vercel -> Project Settings -> Environment Variables, then click Redeploy."
          : "SUPABASE_SECRET_KEY is not configured in .env.local. Add it from Supabase Dashboard -> Settings -> API Keys and restart the server.",
      },
      { status: 503 }
    );
  }

  const admin = createAdminClient();
  const { count } = await admin
    .from("admin_users")
    .select("id", { count: "exact", head: true });

  if ((count ?? 0) > 0) {
    return NextResponse.json(
      { error: "Initial administrator setup is already completed and locked." },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = setupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid input." },
      { status: 400 }
    );
  }

  const expectedSecret = process.env.ADMIN_BOOTSTRAP_SECRET?.trim();
  if (expectedSecret && parsed.data.bootstrapSecret?.trim() !== expectedSecret) {
    return NextResponse.json(
      { error: "Invalid Admin Bootstrap Secret." },
      { status: 403 }
    );
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: parsed.data.email.toLowerCase(),
    password: parsed.data.password,
    email_confirm: true,
    app_metadata: { role: "admin", must_change_password: false },
    user_metadata: { full_name: parsed.data.fullName },
  });

  if (createError || !created.user) {
    return NextResponse.json(
      { error: createError?.message || "Failed to provision admin account." },
      { status: 400 }
    );
  }

  await admin.from("admin_users").insert({
    user_id: created.user.id,
    admin_code: "ADM-001",
    title: "Super Administrator",
    department: parsed.data.department || "Academic Administration",
    is_super_admin: true,
  });

  await logAuditEvent({
    actorUserId: created.user.id,
    actorRole: "admin",
    action: "system.admin_bootstrapped",
    entityType: "admin_user",
    entityId: created.user.id,
  });

  return NextResponse.json({ ok: true });
}
