import "server-only";
import nodemailer from "nodemailer";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { checkRateLimit } from "@/lib/rate-limit";

export interface SmtpStatus {
  configured: boolean;
  host: string | null;
  fromEmail: string;
  fromName: string;
}

export function getSmtpStatus(): SmtpStatus {
  const host = process.env.SMTP_HOST?.trim() || null;
  const user = process.env.SMTP_USER?.trim() || null;
  const pass = process.env.SMTP_PASS?.trim() || null;

  return {
    configured: Boolean(host && user && pass),
    host,
    fromEmail: process.env.SMTP_FROM_EMAIL || "noreply@syllabrix.edu",
    fromName: process.env.SMTP_FROM_NAME || "SYLLABRIX Academy",
  };
}

function escapeHtmlValue(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function renderTemplateString(
  template: string,
  variables: Record<string, string | number | null | undefined>,
  escapeValues = true
): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    const raw = String(variables[key] ?? "");
    return escapeValues ? escapeHtmlValue(raw) : raw;
  });
}

function createTransporter() {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === "true" || port === 465;
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();

  if (!host || !user || !pass) {
    return null;
  }

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });
}

export async function queueAndSendEmail(params: {
  recipientUserId?: string | null;
  recipientEmail: string;
  eventType: string;
  templateKey?: string;
  subject?: string;
  bodyHtml?: string;
  variables?: Record<string, string | number | null | undefined>;
  createdBy?: string | null;
}): Promise<{ id?: string; status: "sent" | "failed" | "queued"; error?: string }> {
  if (!hasAdminSecretKey()) {
    return { status: "failed", error: "Server secret key not configured." };
  }

  const admin = createAdminClient();
  let finalSubject = params.subject || "SYLLABRIX Notification";
  let finalBodyHtml = params.bodyHtml || "";

  // Load institution name default
  const { data: instSetting } = await admin
    .from("system_settings")
    .select("value")
    .eq("key", "institution_name")
    .maybeSingle();

  const mergedVars: Record<string, string | number | null | undefined> = {
    institution_name:
      typeof instSetting?.value === "string" ? instSetting.value : "SYLLABRIX Academy",
    login_url: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/login`,
    ...params.variables,
  };

  if (params.templateKey) {
    const { data: tpl } = await admin
      .from("email_templates")
      .select("subject, body_html, is_active")
      .eq("template_key", params.templateKey)
      .maybeSingle();

    if (tpl && tpl.is_active) {
      finalSubject = renderTemplateString(tpl.subject, mergedVars, false);
      finalBodyHtml = renderTemplateString(tpl.body_html, mergedVars, true);
    }
  } else if (params.variables) {
    finalSubject = renderTemplateString(finalSubject, mergedVars, false);
    finalBodyHtml = renderTemplateString(finalBodyHtml, mergedVars, true);
  }

  const { data: logRow, error: insertError } = await admin
    .from("email_logs")
    .insert({
      recipient_user_id: params.recipientUserId ?? null,
      recipient_email: params.recipientEmail,
      subject: finalSubject,
      body_html: finalBodyHtml,
      body_text: finalBodyHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
      template_key: params.templateKey ?? null,
      event_type: params.eventType,
      status: "queued",
      created_by: params.createdBy ?? null,
    })
    .select("id")
    .single();

  if (insertError || !logRow) {
    return { status: "failed", error: insertError?.message || "Failed to log email." };
  }

  return await deliverEmailLogById(logRow.id);
}

export async function deliverEmailLogById(
  emailLogId: string
): Promise<{ id: string; status: "sent" | "failed" | "queued"; error?: string }> {
  const admin = createAdminClient();
  const { data: log } = await admin
    .from("email_logs")
    .select("*")
    .eq("id", emailLogId)
    .single();

  if (!log) {
    return { id: emailLogId, status: "failed", error: "Email log not found." };
  }

  // Rate limit outbound SMTP bursts
  const rl = checkRateLimit("smtp:global", 60, 60_000);
  if (!rl.allowed) {
    await admin
      .from("email_logs")
      .update({
        status: "queued",
        next_retry_at: new Date(Date.now() + 60_000).toISOString(),
        error_message: "Queued due to SMTP rate limit",
      })
      .eq("id", emailLogId);
    return { id: emailLogId, status: "queued", error: "Queued due to SMTP rate limit." };
  }

  const transporter = createTransporter();
  const smtp = getSmtpStatus();
  if (!transporter) {
    const err = "SMTP credentials are not configured (SMTP_HOST, SMTP_USER, SMTP_PASS).";
    await admin
      .from("email_logs")
      .update({
        status: "failed",
        attempts: log.attempts + 1,
        error_message: err,
        next_retry_at: new Date(Date.now() + 15 * 60_000).toISOString(),
      })
      .eq("id", emailLogId);
    return { id: emailLogId, status: "failed", error: err };
  }

  await admin
    .from("email_logs")
    .update({ status: "sending", attempts: log.attempts + 1 })
    .eq("id", emailLogId);

  try {
    const info = await transporter.sendMail({
      from: `"${smtp.fromName}" <${smtp.fromEmail}>`,
      to: log.recipient_email,
      subject: log.subject,
      html: log.body_html,
      text: log.body_text || undefined,
    });

    await admin
      .from("email_logs")
      .update({
        status: "sent",
        provider_message_id: info.messageId,
        sent_at: new Date().toISOString(),
        error_message: null,
        next_retry_at: null,
      })
      .eq("id", emailLogId);

    return { id: emailLogId, status: "sent" };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "SMTP delivery failed";
    const attempts = log.attempts + 1;
    const retryDelayMs = Math.min(60, Math.pow(2, attempts) * 5) * 60_000;
    await admin
      .from("email_logs")
      .update({
        status: "failed",
        error_message: msg,
        next_retry_at:
          attempts < log.max_attempts
            ? new Date(Date.now() + retryDelayMs).toISOString()
            : null,
      })
      .eq("id", emailLogId);

    return { id: emailLogId, status: "failed", error: msg };
  }
}
