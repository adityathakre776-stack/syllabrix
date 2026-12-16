import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import {
  buildGithubActivityStats,
  computeCourseBreakdown,
} from "@/lib/analytics/github-stats";

export async function getAdminDashboardData() {
  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();

  const [
    { count: totalStudents },
    { count: activeStudents },
    { count: totalCourses },
    { count: totalAssignments },
    { count: totalExaminations },
    { count: pendingAssignmentSubs },
    { count: pendingExamEvals },
    { data: evaluatedAttempts },
    { data: recentStudents },
    { data: recentExamActivity },
    { data: coursesData },
    { data: enrollmentsData },
    { data: allSubmissionsData },
  ] = await Promise.all([
    db.from("students").select("id", { count: "exact", head: true }).is("deleted_at", null),
    db
      .from("students")
      .select("id", { count: "exact", head: true })
      .is("deleted_at", null)
      .eq("is_active", true),
    db.from("courses").select("id", { count: "exact", head: true }).is("deleted_at", null),
    db.from("assignments").select("id", { count: "exact", head: true }).is("deleted_at", null),
    db.from("examinations").select("id", { count: "exact", head: true }).is("deleted_at", null),
    db
      .from("assignment_submissions")
      .select("id", { count: "exact", head: true })
      .in("status", ["submitted", "resubmitted"]),
    db
      .from("examination_attempts")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending_evaluation"),
    db
      .from("examination_attempts")
      .select(
        "id, status, percentage, passed, started_at, submitted_at, created_at, correct_count, incorrect_count, time_taken_seconds, examination_id, examinations(title, course_id, courses(code))"
      )
      .in("status", ["evaluated", "submitted", "auto_submitted", "pending_evaluation"])
      .order("submitted_at", { ascending: false })
      .limit(300),
    db
      .from("students")
      .select("id, student_id_code, branch, batch, created_at, profiles(full_name, email)")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(6),
    db
      .from("examination_attempts")
      .select(
        "id, status, percentage, passed, submitted_at, started_at, examinations(title), students(student_id_code, profiles(full_name))"
      )
      .order("created_at", { ascending: false })
      .limit(6),
    db
      .from("courses")
      .select("id, code, title")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(10),
    db.from("enrollments").select("course_id"),
    db
      .from("assignment_submissions")
      .select("submitted_at")
      .order("submitted_at", { ascending: false })
      .limit(300),
  ]);

  const attempts = evaluatedAttempts ?? [];
  const attemptStatsInput = attempts.map((a) => {
    const ex = a.examinations as unknown as {
      courses?: { code?: string } | null;
    } | null;
    return {
      submitted_at: a.submitted_at,
      started_at: a.started_at,
      created_at: a.created_at,
      status: a.status,
      correct_count: a.correct_count,
      incorrect_count: a.incorrect_count,
      time_taken_seconds: a.time_taken_seconds,
      percentage: a.percentage,
      courseLabel: ex?.courses?.code ?? null,
    };
  });

  const platformGithubStats = buildGithubActivityStats({
    attempts: attemptStatsInput,
    submissions: (allSubmissionsData ?? []).map((s) => ({
      submitted_at: s.submitted_at,
    })),
    days: 182,
  });
  const platformCourseBreakdown = computeCourseBreakdown(attemptStatsInput);

  const avgExamScore =
    attempts.length > 0
      ? Number(
          (
            attempts.reduce((sum, a) => sum + Number(a.percentage ?? 0), 0) /
            attempts.length
          ).toFixed(1)
        )
      : 0;

  const decidedAttempts = attempts.filter((a) => a.passed !== null);
  const passPercentage =
    decidedAttempts.length > 0
      ? Number(
          (
            (decidedAttempts.filter((a) => a.passed === true).length /
              decidedAttempts.length) *
            100
          ).toFixed(1)
        )
      : 0;

  const pendingSubmissions = (pendingAssignmentSubs ?? 0) + (pendingExamEvals ?? 0);

  const courseStats = (coursesData ?? []).map((course) => {
    const enrolled = (enrollmentsData ?? []).filter((e) => e.course_id === course.id).length;
    const courseAttempts = attempts.filter(
      (a) => (a.examinations as unknown as { course_id?: string } | null)?.course_id === course.id
    );
    const avgScore =
      courseAttempts.length > 0
        ? Math.round(
            courseAttempts.reduce((sum, a) => sum + Number(a.percentage ?? 0), 0) /
              courseAttempts.length
          )
        : 0;
    return {
      course: course.code,
      enrolled,
      avgScore,
    };
  });

  const scoreTrend = attempts
    .slice(0, 12)
    .reverse()
    .map((a, idx) => ({
      label: `#${idx + 1}`,
      avgPercentage: Number(a.percentage ?? 0),
      attempts: 1,
    }));

  return {
    syncedAt: new Date().toISOString(),
    kpis: {
      totalStudents: totalStudents ?? 0,
      activeStudents: activeStudents ?? 0,
      totalCourses: totalCourses ?? 0,
      totalAssignments: totalAssignments ?? 0,
      totalExaminations: totalExaminations ?? 0,
      pendingSubmissions,
      avgExamScore,
      passPercentage,
    },
    courseStats,
    scoreTrend,
    platformGithubStats,
    platformCourseBreakdown,
    recentStudents: (recentStudents ?? []).map((st) => {
      const prof = st.profiles as unknown as {
        full_name?: string;
        email?: string;
      } | null;
      return {
        id: st.id,
        student_id_code: st.student_id_code,
        batch: st.batch,
        created_at: st.created_at,
        full_name: prof?.full_name || st.student_id_code,
        email: prof?.email || "",
      };
    }),
    recentExamActivity: (recentExamActivity ?? []).map((act) => {
      const exam = act.examinations as unknown as { title?: string } | null;
      const stu = act.students as unknown as {
        student_id_code?: string;
        profiles?: { full_name?: string };
      } | null;
      return {
        id: act.id,
        status: act.status,
        percentage: Number(act.percentage ?? 0),
        passed: act.passed,
        examTitle: exam?.title || "Examination",
        studentName: stu?.profiles?.full_name || stu?.student_id_code || "Student",
      };
    }),
  };
}

export type AdminDashboardPayload = Awaited<ReturnType<typeof getAdminDashboardData>>;
