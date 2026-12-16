import { NextResponse } from "next/server";
import { getApiAuthContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";

export async function GET() {
  const auth = await getApiAuthContext("student");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const userClient = await createClient();
  // RLS enforces assigned examinations only!
  const { data: exams, error } = await userClient
    .from("examinations")
    .select(
      "id, title, description, course_id, subject_id, starts_at, ends_at, duration_minutes, total_marks, passing_marks, negative_marking_enabled, max_attempts, result_visibility, results_published, instructions, status, courses(code, title), subjects(title)"
    )
    .is("deleted_at", null)
    .order("starts_at", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const db = hasAdminSecretKey() ? createAdminClient() : userClient;
  const { data: attempts } = await db
    .from("examination_attempts")
    .select("id, examination_id, attempt_number, status, started_at, expires_at, submitted_at, obtained_marks, total_marks, percentage, passed")
    .eq("student_id", auth.ctx.student.id)
    .order("attempt_number", { ascending: false });

  return NextResponse.json({
    examinations: exams ?? [],
    attempts: attempts ?? [],
  });
}
