"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  BookOpen,
  ClipboardCheck,
  Clock,
  FileCheck,
  Pause,
  Play,
  RefreshCw,
  TrendingUp,
  Users,
  Wand2,
} from "lucide-react";
import type { AdminDashboardPayload } from "@/lib/analytics/admin-dashboard-data";
import { formatDateTime } from "@/lib/utils";
import { AdminDashboardCharts } from "@/components/admin/dashboard-charts";
import { GithubActivityHeatmap } from "@/components/analytics/github-activity-heatmap";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function LiveAdminDashboard({
  initialData,
}: {
  initialData: AdminDashboardPayload;
}) {
  const [data, setData] = useState<AdminDashboardPayload>(initialData);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const refreshNow = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/admin/dashboard", { cache: "no-store" });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetch("/api/admin/dashboard", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d) setData(d);
          })
          .catch(() => {});
      }
    }, 12_000);
    return () => clearInterval(timer);
  }, [autoRefresh]);

  const kpis = [
    {
      label: "Total Students",
      value: `${data.kpis.activeStudents} / ${data.kpis.totalStudents}`,
      icon: Users,
      tone: "text-blue-700",
    },
    {
      label: "Courses",
      value: data.kpis.totalCourses,
      icon: BookOpen,
      tone: "text-indigo-600",
    },
    {
      label: "Examinations",
      value: data.kpis.totalExaminations,
      icon: ClipboardCheck,
      tone: "text-blue-800",
    },
    {
      label: "Assignments",
      value: data.kpis.totalAssignments,
      icon: FileCheck,
      tone: "text-sky-600",
    },
    {
      label: "Pending Reviews",
      value: data.kpis.pendingSubmissions,
      icon: Clock,
      tone: "text-amber-600",
    },
    {
      label: "Avg / Pass Rate",
      value: `${data.kpis.avgExamScore}% (${data.kpis.passPercentage}%)`,
      icon: TrendingUp,
      tone: "text-emerald-600",
    },
  ];

  return (
    <div className="space-y-6 syllabrix-fade-up">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Super Admin Overview
            </h1>
            <Badge variant={autoRefresh ? "success" : "secondary"} className="gap-1.5">
              <span
                className={`size-2 rounded-full ${
                  autoRefresh ? "animate-pulse bg-emerald-500" : "bg-slate-400"
                }`}
              />
              {autoRefresh ? "AJAX Auto-Sync (12s)" : "Sync Paused"}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage courses, assign students, synthesize AI tests/assignments, and monitor real-time performance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setAutoRefresh((v) => !v)}
            title={autoRefresh ? "Pause auto-refresh" : "Resume auto-refresh"}
          >
            {autoRefresh ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
            {autoRefresh ? "Pause Sync" : "Resume Sync"}
          </Button>
          <Button size="sm" variant="outline" onClick={refreshNow} disabled={refreshing}>
            <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button variant="outline" asChild>
            <Link href="/admin/students">Students &amp; Courses</Link>
          </Button>
          <Button variant="violet" asChild>
            <Link href="/admin/ai-generator">
              <Wand2 className="size-4" />
              AI Agent Studio
            </Link>
          </Button>
        </div>
      </div>

      {/* Essential KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">{kpi.label}</p>
                  <p className="mt-1 text-xl font-bold text-foreground">{kpi.value}</p>
                </div>
                <div className="flex size-9 items-center justify-center rounded-xl bg-secondary">
                  <Icon className={`size-4 ${kpi.tone}`} />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Course-wise Student Enrollment Summary */}
      {data.courseStats.length > 0 ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-base">Students by Course</CardTitle>
              <CardDescription>
                Live breakdown of registered students across courses.
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/admin/students">Assign Courses</Link>
            </Button>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2.5">
            {data.courseStats.map((c) => (
              <div
                key={c.course}
                className="flex items-center gap-2.5 rounded-xl border border-border bg-secondary/40 px-3.5 py-2"
              >
                <Badge variant="violet">{c.course}</Badge>
                <span className="text-sm font-semibold">{c.enrolled} student(s)</span>
                {c.avgScore > 0 ? (
                  <span className="text-xs text-muted-foreground">• {c.avgScore}% avg</span>
                ) : null}
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {/* Platform-wide GitHub Activity & Time/MCQ Analytics */}
      <GithubActivityHeatmap
        title="Platform Assessment & MCQ Activity Tracker"
        subtitle="Cumulative student tests solved, MCQ accuracy, assignment uploads, and active exam time across all courses."
        activity={data.platformGithubStats.activity}
        summary={data.platformGithubStats.summary}
        courseBreakdown={data.platformCourseBreakdown}
      />

      {/* Interactive Analytics Charts */}
      <AdminDashboardCharts courseStats={data.courseStats} scoreTrend={data.scoreTrend} />

      {/* Recent Activity Grids */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Student Registrations</CardTitle>
              <CardDescription>Newest student accounts provisioned on SYLLABRIX.</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/admin/students">View all</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {data.recentStudents.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No students registered yet. Add students or import a CSV batch.
              </p>
            ) : (
              <div className="space-y-3">
                {data.recentStudents.map((st) => (
                  <div
                    key={st.id}
                    className="flex items-center justify-between rounded-xl border border-border px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {st.full_name}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {st.student_id_code} • {st.email}
                      </p>
                    </div>
                    <div className="shrink-0 pl-3 text-right">
                      {st.batch ? <Badge variant="violet">{st.batch}</Badge> : null}
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {formatDateTime(st.created_at)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Examination Activity</CardTitle>
              <CardDescription>Live attempts, submissions, and evaluation states.</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/admin/results">View results</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {data.recentExamActivity.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No examination attempts recorded yet.
              </p>
            ) : (
              <div className="space-y-3">
                {data.recentExamActivity.map((act) => (
                  <div
                    key={act.id}
                    className="flex items-center justify-between rounded-xl border border-border px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {act.examTitle}
                      </p>
                      <p className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                        <Activity className="size-3.5 text-indigo-500" />
                        {act.studentName}
                      </p>
                    </div>
                    <div className="shrink-0 pl-3 text-right">
                      <Badge
                        variant={
                          act.status === "evaluated"
                            ? act.passed
                              ? "success"
                              : "destructive"
                            : "warning"
                        }
                      >
                        {act.status.replace("_", " ")}
                      </Badge>
                      <p className="mt-1 font-mono text-xs text-muted-foreground">
                        {act.status === "in_progress" ? "In progress" : `${act.percentage}%`}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
