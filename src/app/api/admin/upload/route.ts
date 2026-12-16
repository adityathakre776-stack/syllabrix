import { NextResponse } from "next/server";
import { getApiAuthContext } from "@/lib/auth/session";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { sanitizeFileName, validateFileUpload } from "@/lib/security/upload";

export async function POST(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const formData = await request.formData();
  const bucket = String(formData.get("bucket") || "course-thumbnails");
  const file = formData.get("file") as File | null;

  if (!file) {
    return NextResponse.json({ error: "No file uploaded." }, { status: 400 });
  }

  if (bucket !== "course-thumbnails" && bucket !== "ai-documents") {
    return NextResponse.json({ error: "Invalid bucket." }, { status: 400 });
  }

  const check = validateFileUpload(
    file,
    bucket === "course-thumbnails" ? "image" : "material",
    15 * 1024 * 1024
  );
  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: 400 });
  }

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  const path = `${auth.ctx.userId}/${Date.now()}-${sanitizeFileName(file.name)}`;
  const buf = new Uint8Array(await file.arrayBuffer());

  const { error } = await db.storage.from(bucket).upload(path, buf, {
    contentType: file.type,
    upsert: false,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  if (bucket === "course-thumbnails") {
    const { data } = db.storage.from(bucket).getPublicUrl(path);
    return NextResponse.json({ ok: true, path, publicUrl: data.publicUrl });
  }

  return NextResponse.json({ ok: true, path });
}
