import { NextResponse } from "next/server";
import { getApiAuthContext } from "@/lib/auth/session";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { sanitizeFileName, validateFileUpload } from "@/lib/security/upload";

export async function GET(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { searchParams } = new URL(request.url);
  const courseId = searchParams.get("courseId");

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  let query = db
    .from("study_materials")
    .select("*, courses(code, title), subjects(title), chapters(title)")
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (courseId) query = query.eq("course_id", courseId);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ materials: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const formData = await request.formData();
  const title = String(formData.get("title") || "").trim();
  const description = String(formData.get("description") || "").trim();
  const courseId = String(formData.get("courseId") || "").trim();
  const subjectId = String(formData.get("subjectId") || "").trim() || null;
  const chapterId = String(formData.get("chapterId") || "").trim() || null;
  const materialType = String(formData.get("materialType") || "pdf").trim();
  const externalUrl = String(formData.get("externalUrl") || "").trim() || null;
  const file = formData.get("file") as File | null;

  if (!title || !courseId) {
    return NextResponse.json({ error: "Title and course are required." }, { status: 400 });
  }

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  let filePath: string | null = null;
  let fileName: string | null = null;
  let fileSizeBytes: number | null = null;

  if (file && file.size > 0) {
    const check = validateFileUpload(file, "material", 25 * 1024 * 1024);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }
    const cleanName = sanitizeFileName(file.name);
    const storagePath = `${courseId}/${Date.now()}-${cleanName}`;
    const buffer = new Uint8Array(await file.arrayBuffer());

    const { error: uploadErr } = await db.storage
      .from("course-materials")
      .upload(storagePath, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadErr) {
      return NextResponse.json({ error: uploadErr.message }, { status: 400 });
    }

    filePath = storagePath;
    fileName = file.name;
    fileSizeBytes = file.size;
  }

  const { data, error } = await db
    .from("study_materials")
    .insert({
      title,
      description: description || null,
      course_id: courseId,
      subject_id: subjectId,
      chapter_id: chapterId,
      material_type: materialType,
      file_path: filePath,
      file_name: fileName,
      file_size_bytes: fileSizeBytes,
      external_url: externalUrl,
      uploaded_by: auth.ctx.userId,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, material: data });
}

export async function DELETE(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Material id required." }, { status: 400 });

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  const { error } = await db
    .from("study_materials")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
