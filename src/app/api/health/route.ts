import { NextResponse } from "next/server";
import { hasAdminSecretKey } from "@/lib/supabase/admin";
import { getAiProviderStatus } from "@/lib/ai/provider";
import { getSmtpStatus } from "@/lib/email/mailer";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "syllabrix",
    timestamp: new Date().toISOString(),
    supabaseConfigured: Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
        (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
    ),
    adminKeyConfigured: hasAdminSecretKey(),
    aiConfigured: getAiProviderStatus().configured,
    smtpConfigured: getSmtpStatus().configured,
  });
}
