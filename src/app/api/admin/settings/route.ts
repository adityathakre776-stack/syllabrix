import { NextResponse } from "next/server";
import { getApiAuthContext } from "@/lib/auth/session";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getAiProviderStatus } from "@/lib/ai/provider";
import { getSmtpStatus } from "@/lib/email/mailer";
import { logAuditEvent } from "@/lib/audit";

export async function GET() {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const [
    { data: settings },
    { data: contactMessages },
    { data: aiLogs },
    authSettings,
  ] = await Promise.all([
    db.from("system_settings").select("*").order("key", { ascending: true }),
    db
      .from("contact_messages")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(30),
    db
      .from("ai_usage_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(30),
    supabaseUrl && supabaseKey
      ? fetch(`${supabaseUrl}/auth/v1/settings`, {
          headers: { apikey: supabaseKey },
          cache: "no-store",
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null)
      : Promise.resolve(null),
  ]);

  return NextResponse.json({
    settings: settings ?? [],
    contactMessages: contactMessages ?? [],
    aiLogs: aiLogs ?? [],
    health: {
      hasAdminSecretKey: hasAdminSecretKey(),
      googleOAuthEnabled: Boolean(
        (authSettings as { external?: { google?: boolean } } | null)?.external?.google
      ),
      ai: getAiProviderStatus(),
      smtp: getSmtpStatus(),
    },
  });
}

export async function PATCH(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  if (!body || !Array.isArray(body.updates)) {
    return NextResponse.json({ error: "Updates array required." }, { status: 400 });
  }

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();

  for (const item of body.updates) {
    if (typeof item.key !== "string") continue;
    await db
      .from("system_settings")
      .upsert(
        {
          key: item.key,
          value: item.value,
          is_public: Boolean(item.isPublic),
          updated_by: auth.ctx.userId,
        },
        { onConflict: "key" }
      );
  }

  await logAuditEvent({
    actorUserId: auth.ctx.userId,
    actorRole: "admin",
    action: "settings.updated",
    entityType: "system_settings",
  });

  return NextResponse.json({ ok: true });
}
