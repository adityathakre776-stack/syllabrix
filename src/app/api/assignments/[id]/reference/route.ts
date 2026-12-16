import { NextResponse } from "next/server";
import { getApiAuthContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getApiAuthContext();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const kind = searchParams.get("kind") || "reference";

  const userClient = await createClient();
  const db = hasAdminSecretKey() ? createAdminClient() : userClient;

  if (kind === "submission") {
    const { data: sub } = await userClient
      .from("assignment_submissions")
      .select("id, file_path, file_name")
      .eq("id", id)
      .single();

    if (!sub?.file_path) {
      return NextResponse.json({ error: "Submission file not found." }, { status: 404 });
    }
    const { data: signed } = await db.storage
      .from("assignment-files")
      .createSignedUrl(sub.file_path, 300);
    return NextResponse.json({ url: signed?.signedUrl, fileName: sub.file_name });
  }

  const { data: asg } = await userClient
    .from("assignments")
    .select("id, reference_file_path, reference_file_name")
    .eq("id", id)
    .single();

  if (!asg?.reference_file_path) {
    return NextResponse.json({ error: "Reference file not found." }, { status: 404 });
  }
  const { data: signed } = await db.storage
    .from("assignment-files")
    .createSignedUrl(asg.reference_file_path, 300);
  return NextResponse.json({ url: signed?.signedUrl, fileName: asg.reference_file_name });
}
