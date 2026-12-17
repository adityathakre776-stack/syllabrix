import { NextResponse } from "next/server";
import { hasAdminSecretKey } from "@/lib/supabase/admin";
import { hasPublicSupabaseEnv } from "@/lib/supabase/server";
import { getAiProviderStatus } from "@/lib/ai/provider";
import { getSmtpStatus } from "@/lib/email/mailer";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "syllabrix",
    timestamp: new Date().toISOString(),
    supabaseConfigured: hasPublicSupabaseEnv(),
    adminKeyConfigured: hasAdminSecretKey(),
    aiConfigured: getAiProviderStatus().configured,
    smtpConfigured: getSmtpStatus().configured,
    googleClientConfigured: Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim()),
    environment: process.env.VERCEL === "1" ? "vercel" : "local",
  });
}
