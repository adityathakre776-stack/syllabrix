import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiAuthContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { sanitizeFileName, validateFileUpload } from "@/lib/security/upload";

const profilePatchSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(30).optional().nullable(),
});

export async function GET() {
  const auth = await getApiAuthContext("student");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  const [{ data: profile }, { data: enrollments }] = await Promise.all([
    db.from("profiles").select("id, email, full_name, phone, avatar_url").eq("id", auth.ctx.userId).single(),
    db
      .from("enrollments")
      .select("id, courses(id, code, title)")
      .eq("student_id", auth.ctx.student.id),
  ]);

  return NextResponse.json({
    profile,
    student: auth.ctx.student,
    enrollments: enrollments ?? [],
  });
}

export async function PATCH(request: Request) {
  const auth = await getApiAuthContext("student");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const contentType = request.headers.get("content-type") || "";
  const supabase = await createClient();

  if (contentType.includes("multipart/form-data")) {
    const fd = await request.formData();
    const file = fd.get("avatar") as File | null;
    if (!file) return NextResponse.json({ error: "Avatar file required." }, { status: 400 });

    const check = validateFileUpload(file, "image", 2 * 1024 * 1024);
    if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 });

    const path = `${auth.ctx.userId}/${Date.now()}-${sanitizeFileName(file.name)}`;
    const buf = new Uint8Array(await file.arrayBuffer());
    const { error: upErr } = await supabase.storage
      .from("avatars")
      .upload(path, buf, { contentType: file.type, upsert: true });

    if (upErr) return NextResponse.json({ error: upErr.message }, { status: 400 });

    const { data: urlData } = supabase.storage.from("avatars").getPublicUrl(path);
    await supabase
      .from("profiles")
      .update({ avatar_url: urlData.publicUrl })
      .eq("id", auth.ctx.userId);

    return NextResponse.json({ ok: true, avatarUrl: urlData.publicUrl });
  }

  const body = await request.json().catch(() => null);
  const parsed = profilePatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid profile data." }, { status: 400 });
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.fullName,
      phone: parsed.data.phone || null,
    })
    .eq("id", auth.ctx.userId);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
