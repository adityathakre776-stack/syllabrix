import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { checkRateLimit } from "@/lib/rate-limit";

const contactSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  subject: z.string().trim().min(3).max(200),
  message: z.string().trim().min(10).max(3000),
});

export async function POST(request: Request) {
  const hdrs = await headers();
  const ip = hdrs.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const rl = checkRateLimit(`contact:${ip}`, 5, 10 * 60_000);

  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many messages submitted. Please try again later." },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = contactSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please complete all fields with valid information." },
      { status: 400 }
    );
  }

  if (!hasAdminSecretKey()) {
    return NextResponse.json(
      {
        error:
          "Server database key (SUPABASE_SECRET_KEY) is not configured yet to record public inquiries.",
      },
      { status: 503 }
    );
  }

  const admin = createAdminClient();
  const { error } = await admin.from("contact_messages").insert({
    name: parsed.data.name,
    email: parsed.data.email,
    subject: parsed.data.subject,
    message: parsed.data.message,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
