import { NextResponse } from "next/server";
import { getApiAuthContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const auth = await getApiAuthContext();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim();
  if (q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  const results: Array<{
    type: string;
    id: string;
    title: string;
    subtitle: string;
    href: string;
  }> = [];

  const pattern = `%${q}%`;

  const { data: courses } = await db
    .from("courses")
    .select("id, title, code")
    .is("deleted_at", null)
    .or(`title.ilike.${pattern},code.ilike.${pattern}`)
    .limit(5);

  (courses ?? []).forEach((c) => {
    results.push({
      type: "Course",
      id: c.id,
      title: c.title,
      subtitle: c.code,
      href:
        auth.ctx.role === "admin"
          ? `/admin/courses?courseId=${c.id}`
          : `/student/courses/${c.id}`,
    });
  });

  const { data: exams } = await db
    .from("examinations")
    .select("id, title, status")
    .is("deleted_at", null)
    .ilike("title", pattern)
    .limit(5);

  (exams ?? []).forEach((e) => {
    results.push({
      type: "Examination",
      id: e.id,
      title: e.title,
      subtitle: e.status,
      href:
        auth.ctx.role === "admin"
          ? `/admin/examinations?examId=${e.id}`
          : `/student/examinations`,
    });
  });

  const { data: assignments } = await db
    .from("assignments")
    .select("id, title, status")
    .is("deleted_at", null)
    .ilike("title", pattern)
    .limit(5);

  (assignments ?? []).forEach((a) => {
    results.push({
      type: "Assignment",
      id: a.id,
      title: a.title,
      subtitle: a.status,
      href:
        auth.ctx.role === "admin"
          ? `/admin/assignments`
          : `/student/assignments/${a.id}`,
    });
  });

  if (auth.ctx.role === "admin") {
    const { data: students } = await db
      .from("students")
      .select("id, student_id_code, username, profiles!inner(full_name, email)")
      .is("deleted_at", null)
      .or(`student_id_code.ilike.${pattern},username.ilike.${pattern}`)
      .limit(5);

    (students ?? []).forEach((s) => {
      const prof = s.profiles as unknown as { full_name: string; email: string };
      results.push({
        type: "Student",
        id: s.id,
        title: prof?.full_name || s.username,
        subtitle: `${s.student_id_code} • ${prof?.email || ""}`,
        href: `/admin/students?q=${encodeURIComponent(s.student_id_code)}`,
      });
    });

    const { data: questions } = await db
      .from("questions")
      .select("id, question_text, question_type")
      .is("deleted_at", null)
      .ilike("question_text", pattern)
      .limit(5);

    (questions ?? []).forEach((qn) => {
      results.push({
        type: "Question",
        id: qn.id,
        title: qn.question_text.slice(0, 75),
        subtitle: qn.question_type.toUpperCase(),
        href: `/admin/question-bank?q=${encodeURIComponent(q)}`,
      });
    });
  }

  return NextResponse.json({ results: results.slice(0, 15) });
}
