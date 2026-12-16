import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiAuthContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";

const createTestSchema = z.object({
  title: z.string().trim().min(2).max(160),
  mode: z.enum(["custom", "practice_mcq"]).default("custom"),
  courseId: z.string().uuid().optional().nullable(),
  subjectId: z.string().uuid().optional().nullable(),
  chapterId: z.string().uuid().optional().nullable(),
  topicId: z.string().uuid().optional().nullable(),
  difficulty: z.enum(["easy", "medium", "hard", "mixed"]).default("mixed"),
  questionTypes: z.array(z.string()).default(["mcq"]),
  questionCount: z.number().int().min(1).max(60).default(10),
  durationMinutes: z.number().int().min(5).max(180).default(20),
  allowPause: z.boolean().default(true),
});

export async function GET() {
  const auth = await getApiAuthContext("student");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const userClient = await createClient();
  const db = hasAdminSecretKey() ? createAdminClient() : userClient;

  // Return accessible courses/subjects/chapters + student's custom tests
  const [{ data: tests }, { data: courses }, { data: subjects }, { data: chapters }] =
    await Promise.all([
      db
        .from("custom_tests")
        .select("*, courses(code, title), subjects(title)")
        .eq("student_id", auth.ctx.student.id)
        .order("created_at", { ascending: false })
        .limit(30),
      userClient
        .from("courses")
        .select("id, code, title")
        .eq("is_published", true)
        .is("deleted_at", null),
      userClient
        .from("subjects")
        .select("id, course_id, code, title")
        .eq("is_published", true)
        .is("deleted_at", null),
      userClient
        .from("chapters")
        .select("id, subject_id, title")
        .eq("is_published", true)
        .is("deleted_at", null),
    ]);

  return NextResponse.json({
    tests: tests ?? [],
    courses: courses ?? [],
    subjects: subjects ?? [],
    chapters: chapters ?? [],
  });
}

export async function POST(request: Request) {
  const auth = await getApiAuthContext("student");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (!hasAdminSecretKey()) {
    return NextResponse.json({ error: "Server secret key required." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createTestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid test configuration." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const userClient = await createClient();
  const admin = createAdminClient();

  // Verify student can only query courses they are authorized to access via RLS
  const { data: accessibleCourses } = await userClient
    .from("courses")
    .select("id")
    .eq("is_published", true)
    .is("deleted_at", null);

  const allowedCourseIds = (accessibleCourses ?? []).map((c) => c.id);
  if (allowedCourseIds.length === 0) {
    return NextResponse.json(
      { error: "No accessible published courses found for practice." },
      { status: 400 }
    );
  }

  if (d.courseId && !allowedCourseIds.includes(d.courseId)) {
    return NextResponse.json({ error: "Course access denied." }, { status: 403 });
  }

  let qQuery = admin
    .from("questions")
    .select("id, marks")
    .eq("status", "published")
    .eq("is_verified", true)
    .is("deleted_at", null)
    .in("course_id", d.courseId ? [d.courseId] : allowedCourseIds);

  if (d.subjectId) qQuery = qQuery.eq("subject_id", d.subjectId);
  if (d.chapterId) qQuery = qQuery.eq("chapter_id", d.chapterId);
  if (d.topicId) qQuery = qQuery.eq("topic_id", d.topicId);
  if (d.difficulty !== "mixed") qQuery = qQuery.eq("difficulty", d.difficulty);
  if (d.questionTypes.length > 0) qQuery = qQuery.in("question_type", d.questionTypes);

  const { data: pool, error: poolErr } = await qQuery.limit(250);
  if (poolErr) return NextResponse.json({ error: poolErr.message }, { status: 500 });

  if (!pool || pool.length === 0) {
    return NextResponse.json(
      { error: "No published questions match your selected filters." },
      { status: 404 }
    );
  }

  const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, d.questionCount);
  const totalMarks = shuffled.reduce((s, q) => s + Number(q.marks || 1), 0);

  const { data: test, error } = await admin
    .from("custom_tests")
    .insert({
      student_id: auth.ctx.student.id,
      title: d.title,
      mode: d.mode,
      course_id: d.courseId || null,
      subject_id: d.subjectId || null,
      chapter_id: d.chapterId || null,
      topic_id: d.topicId || null,
      difficulty: d.difficulty,
      question_types: d.questionTypes,
      question_ids: shuffled.map((q) => q.id),
      duration_minutes: d.durationMinutes,
      allow_pause: d.allowPause,
      status: "in_progress",
      total_marks: totalMarks,
    })
    .select("*")
    .single();

  if (error || !test) {
    return NextResponse.json({ error: error?.message || "Unable to create test." }, { status: 400 });
  }

  return NextResponse.json({ ok: true, test });
}
