import { NextResponse } from "next/server";
import { getApiAuthContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { sanitizeFileName, validateFileUpload } from "@/lib/security/upload";
import { recordStudentLearningActivity } from "@/lib/gamification";

export async function GET() {
  const auth = await getApiAuthContext("student");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const userClient = await createClient();
  const { data: assignments, error } = await userClient
    .from("assignments")
    .select("*, courses(code, title), subjects(title)")
    .is("deleted_at", null)
    .order("due_at", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const { data: submissions } = await userClient
    .from("assignment_submissions")
    .select("*")
    .eq("student_id", auth.ctx.student.id);

  return NextResponse.json({
    assignments: assignments ?? [],
    submissions: submissions ?? [],
  });
}

export async function POST(request: Request) {
  const auth = await getApiAuthContext("student");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const formData = await request.formData();
  const assignmentId = String(formData.get("assignmentId") || "").trim();
  const submissionText = String(formData.get("submissionText") || "").trim();
  const file = formData.get("file") as File | null;

  if (!assignmentId) {
    return NextResponse.json({ error: "Assignment id required." }, { status: 400 });
  }

  const userClient = await createClient();
  const db = hasAdminSecretKey() ? createAdminClient() : userClient;

  // Verify assignment visibility via RLS-scoped userClient
  const { data: assignment } = await userClient
    .from("assignments")
    .select("*")
    .eq("id", assignmentId)
    .is("deleted_at", null)
    .single();

  if (!assignment) {
    return NextResponse.json(
      { error: "Assignment not found or access denied." },
      { status: 404 }
    );
  }

  const isPastDeadline = Date.now() > new Date(assignment.due_at).getTime();
  if (isPastDeadline && !assignment.allow_late_submission) {
    return NextResponse.json(
      { error: "The deadline for this assignment has passed." },
      { status: 403 }
    );
  }

  const { data: existingSub } = await db
    .from("assignment_submissions")
    .select("id, status")
    .eq("assignment_id", assignmentId)
    .eq("student_id", auth.ctx.student.id)
    .maybeSingle();

  if (existingSub && !assignment.allow_resubmission) {
    return NextResponse.json(
      { error: "Resubmissions are not allowed for this assignment." },
      { status: 403 }
    );
  }

  if (!submissionText && (!file || file.size === 0)) {
    return NextResponse.json(
      { error: "Attach a submission file or enter your text response." },
      { status: 400 }
    );
  }

  let filePath: string | null = null;
  let fileName: string | null = null;
  let fileSizeBytes: number | null = null;
  let mimeType: string | null = null;

  if (file && file.size > 0) {
    const check = validateFileUpload(file, "submission", 20 * 1024 * 1024);
    if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 });

    const cleanName = sanitizeFileName(file.name);
    const storagePath = `submissions/${auth.ctx.userId}/${assignmentId}/${Date.now()}-${cleanName}`;
    const buf = new Uint8Array(await file.arrayBuffer());

    const { error: uploadErr } = await db.storage
      .from("assignment-files")
      .upload(storagePath, buf, { contentType: file.type, upsert: true });

    if (uploadErr) return NextResponse.json({ error: uploadErr.message }, { status: 400 });

    filePath = storagePath;
    fileName = file.name;
    fileSizeBytes = file.size;
    mimeType = file.type;
  }

  const { data: submission, error } = await db
    .from("assignment_submissions")
    .upsert(
      {
        assignment_id: assignmentId,
        student_id: auth.ctx.student.id,
        submission_text: submissionText || null,
        ...(filePath ? { file_path: filePath, file_name: fileName, file_size_bytes: fileSizeBytes, mime_type: mimeType } : {}),
        status: existingSub ? "resubmitted" : "submitted",
        submitted_at: new Date().toISOString(),
      },
      { onConflict: "assignment_id,student_id" }
    )
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await recordStudentLearningActivity(auth.ctx.student.id, 30, [
    {
      badgeKey: "first_assignment",
      title: "Consistent Contributor",
      description: "Submitted your first assignment on SYLLABRIX.",
      icon: "file-check",
      xpAwarded: 50,
    },
  ]);

  return NextResponse.json({ ok: true, submission });
}
