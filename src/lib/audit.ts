import "server-only";
import { headers } from "next/headers";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";

export async function logAuditEvent(params: {
  actorUserId: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  if (!hasAdminSecretKey()) return;

  try {
    const hdrs = await headers();
    const forwarded = hdrs.get("x-forwarded-for");
    const ip = forwarded ? forwarded.split(",")[0].trim() : hdrs.get("x-real-ip");
    const ua = hdrs.get("user-agent");

    const admin = createAdminClient();
    await admin.from("audit_logs").insert({
      actor_user_id: params.actorUserId,
      actor_role: params.actorRole ?? null,
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId ?? null,
      metadata: params.metadata ?? {},
      ip_address: ip ?? null,
      user_agent: ua ?? null,
    });
  } catch {
    // Non-blocking audit trail write
  }
}
