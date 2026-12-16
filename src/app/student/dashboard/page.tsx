import Link from "next/link";
import {
  BookOpen,
  Bot,
  CalendarClock,
  ClipboardCheck,
  FileCheck,
  GraduationCap,
  Terminal,
  TrendingUp,
} from "lucide-react";
import { requireStudent } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { formatDateTime } from "@/lib/utils";
import {
  buildGithubActivityStats,
  computeCourseBreakdown,
} from "@/lib/analytics/github-stats";
import { GithubActivityHeatmap } from "@/components/analytics/github-activity-heatmap";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function StudentDashboardPage() {
  const ctx = await requireStudent();
  const userClient = await createClient();
  const db = hasAdminSecretKey() ? createAdminClient() : userClient;

  const [
    { data: enrollments },
    { data: exams },
    { data: assignments },
    { data: submissions },
    { data: attempts },
  ] = await Promise.all([
    userClient
      .from("enrollments")
      .select("id, courses(id, code, title)")
      .eq("student_id", ctx.student.id),
    userClient
      .from("examinations")
      .select("id, title, starts_at, ends_at, duration_minutes, total_marks, courses(code)")
      .is("deleted_at", null)
      .in("status", ["scheduled", "active"])
      .order("starts_at", { ascending: true })
      .limit(6),
    userClient
      .from("assignments")
      .select("id, title, due_at, max_marks, courses(code)")
      .is("deleted_at", null)
      .eq("status", "published")
      .order("due_at", { ascending: true })
      .limit(6),
    userClient
      .from("assignment_submissions")
      .select("assignment_id, status, submitted_at")
      .eq("student_id", ctx.student.id),
    db
      .from("examination_attempts")
      .select(
        "id, examination_id, status, started_at, created_at, obtained_marks, total_marks, percentage, passed, submitted_at, correct_count, incorrect_count, time_taken_seconds, examinations(title, results_published, result_visibility, courses(code))"
      )
      .eq("student_id", ctx.student.id)
      .neq("status", "in_progress")
      .order("submitted_at", { ascending: false })
      .limit(250),
  ]);

  const attemptStatsInput = (attempts ?? []).map((a) => {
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

  const githubStats = buildGithubActivityStats({
    attempts: attemptStatsInput,
    submissions: (submissions ?? []).map((s) => ({ submitted_at: s.submitted_at })),
    days: 182,
  });
  const courseBreakdown = computeCourseBreakdown(attemptStatsInput);

  const submittedAsgIds = new Set((submissions ?? []).map((s) => s.assignment_id));
  const pendingAssignments = (assignments ?? []).filter((a) => !submittedAsgIds.has(a.id));

  const visibleAttempts = (attempts ?? []).filter((a) => {
    const ex = a.examinations as unknown as {
      results_published: boolean;
      result_visibility: string;
    } | null;
    return ex?.results_published || ex?.result_visibility === "instant";
  });

  const avgMarks =
    visibleAttempts.length > 0
      ? Math.round(
          visibleAttempts.reduce((sum, a) => sum + Number(a.percentage ?? 0), 0) /
            visibleAttempts.length
        )
      : 0;

  const enrolledCourses = (enrollments ?? [])
    .map((e) => e.courses as unknown as { id: string; code: string; title: string } | null)
    .filter((c): c is { id: string; code: string; title: string } => Boolean(c));

  return (
    <div className="space-y-6 syllabrix-fade-up">
      {/* Essential Student Summary Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-blue-950 via-indigo-900 to-violet-900 p-6 text-white shadow-lg">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-200">
              {ctx.student.student_id_code}
              {ctx.student.batch ? ` • Batch ${ctx.student.batch}` : ""}
            </p>
            <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
              Welcome, {ctx.fullName}
            </h1>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <span className="text-xs text-indigo-100">Assigned Course:</span>
              {enrolledCourses.length > 0 ? (
                enrolledCourses.map((c) => (
                  <Badge
                    key={c.id}
                    className="border-white/25 bg-white/15 text-white hover:bg-white/20"
                  >
                    {c.code} — {c.title}
                  </Badge>
                ))
              ) : (
                <Badge className="border-amber-300/30 bg-amber-500/20 text-amber-100">
                  Pending Course Assignment by Admin
                </Badge>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button className="bg-white text-slate-900 hover:bg-slate-100" asChild>
              <Link href="/student/examinations">
                <ClipboardCheck className="size-4" />
                My Examinations
              </Link>
            </Button>
            <Button
              variant="outline"
              className="border-white/30 bg-white/10 text-white hover:bg-white/20"
              asChild
            >
              <Link href="/student/assignments">
                <FileCheck className="size-4" />
                Assignments
              </Link>
            </Button>
            <Button
              variant="outline"
              className="border-cyan-300/40 bg-cyan-500/20 text-white hover:bg-cyan-500/30"
              asChild
            >
              <Link href="/student/compiler">
                <Terminal className="size-4" />
                Code Lab
              </Link>
            </Button>
            <Button
              variant="outline"
              className="border-emerald-300/40 bg-emerald-500/20 text-white hover:bg-emerald-500/30"
              asChild
            >
              <Link href="/student/ai-assistant">
                <Bot className="size-4" />
                AI Tutor
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Essential KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs text-muted-foreground">Assigned Courses</p>
              <p className="mt-1 text-2xl font-bold">{enrolledCourses.length}</p>
            </div>
            <BookOpen className="size-6 text-blue-700" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs text-muted-foreground">Upcoming Exams</p>
              <p className="mt-1 text-2xl font-bold">{exams?.length ?? 0}</p>
            </div>
            <ClipboardCheck className="size-6 text-indigo-600" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs text-muted-foreground">Pending Assignments</p>
              <p className="mt-1 text-2xl font-bold">{pendingAssignments.length}</p>
            </div>
            <FileCheck className="size-6 text-amber-600" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs text-muted-foreground">Average Score</p>
              <p className="mt-1 text-2xl font-bold">{avgMarks}%</p>
            </div>
            <TrendingUp className="size-6 text-emerald-600" />
          </CardContent>
        </Card>
      </div>

      {/* GitHub-style Contribution & Test Performance Tracker */}
      <GithubActivityHeatmap
        title="Learning & Examination Activity Tracker"
        subtitle="Your tests completed, MCQs solved, active test time, and accuracy over the last 6 months."
        activity={githubStats.activity}
        summary={githubStats.summary}
        courseBreakdown={courseBreakdown}
      />

      {/* Essential Assessments & Deadlines */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Assigned Examinations</CardTitle>
              <CardDescription>Tests assigned specifically to you or your course.</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/student/examinations">View all</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {!exams || exams.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No examinations assigned right now.
              </p>
            ) : (
              <div className="space-y-3">
                {exams.map((ex) => {
                  const crs = ex.courses as unknown as { code: string } | null;
                  return (
                    <div
                      key={ex.id}
                      className="flex items-center justify-between rounded-xl border border-border px-4 py-3"
                    >
                      <div className="min-w-0 pr-3">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-semibold">{ex.title}</p>
                          {crs ? <Badge variant="secondary">{crs.code}</Badge> : null}
                        </div>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <CalendarClock className="size-3.5 text-indigo-500" />
                          {formatDateTime(ex.starts_at)} • {ex.duration_minutes} mins
                        </p>
                      </div>
                      <Button size="sm" variant="violet" asChild>
                        <Link href={`/student/examinations/${ex.id}/take`}>Start</Link>
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Pending Assignments</CardTitle>
              <CardDescription>Open homework waiting for your submission.</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/student/assignments">View all</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {pendingAssignments.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                All assigned tasks have been submitted.
              </p>
            ) : (
              <div className="space-y-3">
                {pendingAssignments.slice(0, 5).map((asg) => {
                  const crs = asg.courses as unknown as { code: string } | null;
                  return (
                    <div
                      key={asg.id}
                      className="flex items-center justify-between rounded-xl border border-border px-4 py-3"
                    >
                      <div className="min-w-0 pr-3">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-semibold">{asg.title}</p>
                          {crs ? <Badge variant="secondary">{crs.code}</Badge> : null}
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Due {formatDateTime(asg.due_at)} • {asg.max_marks} marks
                        </p>
                      </div>
                      <Button size="sm" variant="outline" asChild>
                        <Link href={`/student/assignments/${asg.id}`}>Submit</Link>
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Results */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <GraduationCap className="size-4 text-emerald-600" />
              Recent Results
            </CardTitle>
            <CardDescription>Your latest released examination outcomes.</CardDescription>
          </div>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/student/results">All Results</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {visibleAttempts.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Released examination results will appear here.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {visibleAttempts.slice(0, 6).map((a) => {
                const ex = a.examinations as unknown as { title: string } | null;
                return (
                  <Link
                    key={a.id}
                    href={`/student/results/${a.id}`}
                    className="flex items-center justify-between rounded-xl border border-border px-4 py-3 transition-colors hover:bg-secondary/60"
                  >
                    <div className="min-w-0 pr-3">
                      <p className="truncate text-sm font-semibold">
                        {ex?.title || "Examination"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {a.obtained_marks}/{a.total_marks} marks
                      </p>
                    </div>
                    <Badge variant={a.passed ? "success" : "destructive"}>
                      {Math.round(Number(a.percentage ?? 0))}%
                    </Badge>
                  </Link>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
