import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiAuthContext } from "@/lib/auth/session";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { createNotification } from "@/lib/notifications";
import { logAuditEvent } from "@/lib/audit";

const gradeSchema = z.object({
  submissionId: z.string().uuid(),
  marksObtained: z.number().min(0),
  feedback: z.string().max(4000).optional(),
  status: z.enum(["graded", "returned"]).default("graded"),
});

export async function GET() {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  const { data, error } = await db
    .from("assignment_submissions")
    .select(
      "*, assignments(id, title, max_marks, due_at, courses(code, title)), students(id, user_id, student_id_code, batch, profiles(full_name, email))"
    )
    .order("submitted_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ submissions: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = gradeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid grading payload." }, { status: 400 });
  }

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  const { data: sub, error } = await db
    .from("assignment_submissions")
    .update({
      marks_obtained: parsed.data.marksObtained,
      feedback: parsed.data.feedback || null,
      status: parsed.data.status,
      graded_by: auth.ctx.userId,
      graded_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.submissionId)
    .select("*, assignments(title, max_marks), students(user_id)")
    .single();

  if (error || !sub) {
    return NextResponse.json({ error: error?.message || "Grading failed." }, { status: 400 });
  }

  const asg = sub.assignments as unknown as { title: string; max_marks: number };
  const stu = sub.students as unknown as { user_id: string };
  if (stu?.user_id) {
    await createNotification({
      userId: stu.user_id,
      title: `Assignment Graded: ${asg?.title}`,
      message: `Marks: ${sub.marks_obtained}/${asg?.max_marks}. Check teacher feedback.`,
      category: "assignment",
      link: `/student/assignments/${sub.assignment_id}`,
    });
  }

  await logAuditEvent({
    actorUserId: auth.ctx.userId,
    actorRole: "admin",
    action: "assignment.submission_graded",
    entityType: "assignment_submission",
    entityId: sub.id,
    metadata: { marks: sub.marks_obtained },
  });

  return NextResponse.json({ ok: true, submission: sub });
}
