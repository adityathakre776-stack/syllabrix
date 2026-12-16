import { NextResponse } from "next/server";
import { getApiAuthContext } from "@/lib/auth/session";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { searchParams } = new URL(request.url);
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const courseId = searchParams.get("courseId");

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();

  let attemptsQuery = db
    .from("examination_attempts")
    .select(
      "id, examination_id, student_id, status, obtained_marks, total_marks, percentage, passed, submitted_at, examinations(id, title, course_id, subject_id, courses(code, title), subjects(title)), students(id, student_id_code, batch, profiles(full_name))"
    )
    .neq("status", "in_progress")
    .order("submitted_at", { ascending: false });

  if (from) attemptsQuery = attemptsQuery.gte("submitted_at", new Date(from).toISOString());
  if (to) attemptsQuery = attemptsQuery.lte("submitted_at", new Date(`${to}T23:59:59`).toISOString());

  const [
    { data: attempts },
    { data: answers },
    { data: assignments },
    { data: submissions },
    { data: courses },
    { data: enrollments },
    { data: exams },
  ] = await Promise.all([
    attemptsQuery,
    db
      .from("student_answers")
      .select(
        "question_id, is_correct, marks_awarded, questions(id, question_text, question_type, difficulty, subject_id, chapter_id, subjects(title), chapters(title))"
      )
      .limit(1000),
    db.from("assignments").select("id, title, course_id").is("deleted_at", null),
    db.from("assignment_submissions").select("assignment_id, student_id, status, marks_obtained"),
    db.from("courses").select("id, code, title").is("deleted_at", null),
    db.from("enrollments").select("course_id, student_id"),
    db.from("examinations").select("id, title, course_id").is("deleted_at", null),
  ]);

  const filteredAttempts = (attempts ?? []).filter((a) => {
    if (!courseId || courseId === "all") return true;
    const ex = a.examinations as unknown as { course_id?: string } | null;
    return ex?.course_id === courseId;
  });

  // 1. Course-wise results
  const courseMap = new Map<string, { code: string; title: string; scores: number[]; passes: number }>();
  for (const c of courses ?? []) {
    courseMap.set(c.id, { code: c.code, title: c.title, scores: [], passes: 0 });
  }
  for (const a of filteredAttempts) {
    const ex = a.examinations as unknown as { course_id?: string } | null;
    if (ex?.course_id && courseMap.has(ex.course_id)) {
      const entry = courseMap.get(ex.course_id)!;
      entry.scores.push(Number(a.percentage ?? 0));
      if (a.passed) entry.passes++;
    }
  }
  const courseResults = Array.from(courseMap.entries()).map(([id, v]) => ({
    courseId: id,
    code: v.code,
    title: v.title,
    attempts: v.scores.length,
    avgPercentage:
      v.scores.length > 0
        ? Math.round(v.scores.reduce((s, n) => s + n, 0) / v.scores.length)
        : 0,
    passRate: v.scores.length > 0 ? Math.round((v.passes / v.scores.length) * 100) : 0,
  }));

  // 2. Subject-wise & Chapter-wise accuracy
  const subjectMap = new Map<string, { total: number; correct: number }>();
  const chapterMap = new Map<string, { total: number; correct: number }>();
  const questionMap = new Map<string, { text: string; type: string; total: number; correct: number }>();

  for (const ans of answers ?? []) {
    const q = ans.questions as unknown as {
      id: string;
      question_text: string;
      question_type: string;
      subjects?: { title: string } | null;
      chapters?: { title: string } | null;
    } | null;
    if (!q) continue;

    if (q.subjects?.title) {
      const cur = subjectMap.get(q.subjects.title) || { total: 0, correct: 0 };
      cur.total++;
      if (ans.is_correct) cur.correct++;
      subjectMap.set(q.subjects.title, cur);
    }

    if (q.chapters?.title) {
      const cur = chapterMap.get(q.chapters.title) || { total: 0, correct: 0 };
      cur.total++;
      if (ans.is_correct) cur.correct++;
      chapterMap.set(q.chapters.title, cur);
    }

    const qCur = questionMap.get(q.id) || {
      text: q.question_text,
      type: q.question_type,
      total: 0,
      correct: 0,
    };
    qCur.total++;
    if (ans.is_correct) qCur.correct++;
    questionMap.set(q.id, qCur);
  }

  const subjectAccuracy = Array.from(subjectMap.entries()).map(([name, s]) => ({
    subject: name,
    attempts: s.total,
    accuracy: s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0,
  }));

  const chapterAccuracy = Array.from(chapterMap.entries()).map(([name, c]) => ({
    chapter: name,
    attempts: c.total,
    accuracy: c.total > 0 ? Math.round((c.correct / c.total) * 100) : 0,
  }));

  const questionPerformance = Array.from(questionMap.entries())
    .map(([id, q]) => ({
      questionId: id,
      questionText: q.text.slice(0, 90),
      type: q.type,
      responses: q.total,
      accuracy: q.total > 0 ? Math.round((q.correct / q.total) * 100) : 0,
    }))
    .slice(0, 30);

  // 3. Student rankings & individual summary
  const studentSummaryMap = new Map<
    string,
    { code: string; name: string; batch: string; scores: number[]; passes: number }
  >();
  for (const a of filteredAttempts) {
    const st = a.students as unknown as {
      id: string;
      student_id_code: string;
      batch: string | null;
      profiles?: { full_name: string } | null;
    } | null;
    if (!st) continue;
    const cur = studentSummaryMap.get(st.id) || {
      code: st.student_id_code,
      name: st.profiles?.full_name || st.student_id_code,
      batch: st.batch || "—",
      scores: [],
      passes: 0,
    };
    cur.scores.push(Number(a.percentage ?? 0));
    if (a.passed) cur.passes++;
    studentSummaryMap.set(st.id, cur);
  }

  const rankings = Array.from(studentSummaryMap.entries())
    .map(([studentId, s]) => ({
      studentId,
      studentCode: s.code,
      studentName: s.name,
      batch: s.batch,
      examsTaken: s.scores.length,
      avgScore: Math.round(s.scores.reduce((a, b) => a + b, 0) / s.scores.length),
      passCount: s.passes,
    }))
    .sort((a, b) => b.avgScore - a.avgScore);

  // 4. Assignment completion
  const assignmentCompletion = (assignments ?? []).map((asg) => {
    const expected = (enrollments ?? []).filter((e) => e.course_id === asg.course_id).length;
    const received = (submissions ?? []).filter((s) => s.assignment_id === asg.id).length;
    return {
      title: asg.title,
      expected,
      received,
      completionRate: expected > 0 ? Math.min(100, Math.round((received / expected) * 100)) : 0,
    };
  });

  // 5. Pass/Fail analysis & Exam attendance
  const passedCount = filteredAttempts.filter((a) => a.passed === true).length;
  const failedCount = filteredAttempts.filter((a) => a.passed === false).length;
  const pendingCount = filteredAttempts.filter((a) => a.passed === null).length;

  const examAttendance = (exams ?? []).map((ex) => {
    const expected = (enrollments ?? []).filter((e) => e.course_id === ex.course_id).length;
    const attended = new Set(
      filteredAttempts
        .filter((a) => a.examination_id === ex.id)
        .map((a) => a.student_id)
    ).size;
    return {
      examTitle: ex.title,
      expected,
      attended,
      attendanceRate: expected > 0 ? Math.min(100, Math.round((attended / expected) * 100)) : 0,
    };
  });

  return NextResponse.json({
    courses: courses ?? [],
    courseResults,
    subjectAccuracy,
    chapterAccuracy,
    questionPerformance,
    rankings,
    assignmentCompletion,
    examAttendance,
    passFail: { passedCount, failedCount, pendingCount },
  });
}
