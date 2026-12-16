import { NextResponse } from "next/server";
import { getApiAuthContext } from "@/lib/auth/session";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getApiAuthContext();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  const userClient = await createClient();

  // Verify access via RLS (student must be enrolled or course public/batch; admin always allowed)
  const { data: material, error } = await userClient
    .from("study_materials")
    .select("id, file_path, file_name, external_url")
    .eq("id", id)
    .is("deleted_at", null)
    .single();

  if (error || !material) {
    return NextResponse.json({ error: "Material not found or access denied." }, { status: 404 });
  }

  if (material.external_url && !material.file_path) {
    return NextResponse.json({ url: material.external_url, fileName: material.file_name });
  }

  if (!material.file_path) {
    return NextResponse.json({ error: "No downloadable file attached." }, { status: 404 });
  }

  const storageClient = hasAdminSecretKey() ? createAdminClient() : userClient;
  const { data: signed, error: signErr } = await storageClient.storage
    .from("course-materials")
    .createSignedUrl(material.file_path, 300);

  if (signErr || !signed?.signedUrl) {
    return NextResponse.json(
      { error: signErr?.message || "Unable to generate download URL." },
      { status: 500 }
    );
  }

  return NextResponse.json({ url: signed.signedUrl, fileName: material.file_name });
}
