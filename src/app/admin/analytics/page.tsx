"use client";

import { useEffect, useState } from "react";
import Papa from "papaparse";
import { AdminSubnav } from "@/components/admin/admin-subnav";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { DonutChartCard } from "@/components/results/result-charts";
import { BarChart3, Download } from "lucide-react";
import { exportReportTablePdf } from "@/lib/pdf/paper-export";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function AdminAnalyticsPage() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [courseId, setCourseId] = useState("all");
  const [data, setData] = useState<{
    courses: Array<{ id: string; code: string; title: string }>;
    courseResults: Array<{
      code: string;
      title: string;
      attempts: number;
      avgPercentage: number;
      passRate: number;
    }>;
    subjectAccuracy: Array<{ subject: string; attempts: number; accuracy: number }>;
    chapterAccuracy: Array<{ chapter: string; attempts: number; accuracy: number }>;
    questionPerformance: Array<{
      questionId: string;
      questionText: string;
      type: string;
      responses: number;
      accuracy: number;
    }>;
    rankings: Array<{
      studentId: string;
      studentCode: string;
      studentName: string;
      batch: string;
      examsTaken: number;
      avgScore: number;
      passCount: number;
    }>;
    assignmentCompletion: Array<{
      title: string;
      expected: number;
      received: number;
      completionRate: number;
    }>;
    examAttendance: Array<{
      examTitle: string;
      expected: number;
      attended: number;
      attendanceRate: number;
    }>;
    passFail: { passedCount: number; failedCount: number; pendingCount: number };
  } | null>(null);

  async function load() {
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (courseId !== "all") params.set("courseId", courseId);
    const res = await fetch(`/api/admin/analytics?${params.toString()}`, {
      cache: "no-store",
    });
    if (res.ok) setData(await res.json());
  }

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (courseId !== "all") params.set("courseId", courseId);
    fetch(`/api/admin/analytics?${params.toString()}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (active && d) setData(d);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);

  function exportRankingsCsv() {
    if (!data) return;
    const csv = Papa.unparse(data.rankings);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "syllabrix-analytics-rankings.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportAnalyticsPdf() {
    if (!data) return;
    exportReportTablePdf({
      title: "SYLLABRIX — Student Rankings & Performance Report",
      subtitle: `Generated ${new Date().toLocaleString()}`,
      headers: ["Rank", "Student ID", "Name", "Batch", "Exams Taken", "Avg Score %", "Passes"],
      rows: data.rankings.map((r, i) => [
        i + 1,
        r.studentCode,
        r.studentName,
        r.batch,
        r.examsTaken,
        `${r.avgScore}%`,
        r.passCount,
      ]),
      fileName: "syllabrix-analytics-report",
    });
  }

  const pieData = data
    ? [
        { name: "Passed", value: data.passFail.passedCount, color: "#10b981" },
        { name: "Failed", value: data.passFail.failedCount, color: "#ef4444" },
        { name: "Pending Eval", value: data.passFail.pendingCount, color: "#f59e0b" },
      ].filter((x) => x.value > 0)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <BarChart3 className="size-6 text-indigo-600" />
            Analytics &amp; Institutional Reports
          </h1>
          <p className="text-sm text-muted-foreground">
            Comprehensive course, subject, chapter, attendance, question-wise, and student rankings.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportRankingsCsv} disabled={!data}>
            <Download className="size-4" />
            Export CSV
          </Button>
          <Button variant="violet" onClick={exportAnalyticsPdf} disabled={!data}>
            <Download className="size-4" />
            Export PDF
          </Button>
        </div>
      </div>

      <AdminSubnav
        items={[
          { label: "Results & Evaluation", href: "/admin/results" },
          { label: "Analytics & Reports", href: "/admin/analytics" },
        ]}
      />

      {/* Filters */}
      <Card>
        <CardContent className="p-4 grid gap-3 sm:grid-cols-4 items-end">
          <div className="space-y-1">
            <Label className="text-xs">From Date</Label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">To Date</Label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Course</Label>
            <Select value={courseId} onValueChange={setCourseId}>
              <SelectTrigger><SelectValue placeholder="All Courses" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Courses</SelectItem>
                {(data?.courses ?? []).map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.code} — {c.title}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button variant="violet" onClick={load}>Apply Filters</Button>
        </CardContent>
      </Card>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Subject Accuracy (%)</CardTitle>
            <CardDescription>Average student correctness across subjects.</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {!data || data.subjectAccuracy.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                No graded subject responses yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.subjectAccuracy}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="subject" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="accuracy" name="Accuracy (%)" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <DonutChartCard
          title="Pass / Fail Distribution"
          description="Interactive outcome donut breakdown of submitted attempts."
          centerValue={
            data && data.passFail.passedCount + data.passFail.failedCount > 0
              ? `${Math.round(
                  (data.passFail.passedCount /
                    (data.passFail.passedCount + data.passFail.failedCount)) *
                    100
                )}%`
              : "0%"
          }
          centerLabel="Pass Rate"
          data={pieData}
        />
      </div>

      {/* Detailed Report Tabs */}
      <Tabs defaultValue="rankings">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="rankings">Rankings &amp; Students</TabsTrigger>
          <TabsTrigger value="courses">Course Results</TabsTrigger>
          <TabsTrigger value="chapters">Chapter Accuracy</TabsTrigger>
          <TabsTrigger value="attendance">Exam Attendance</TabsTrigger>
          <TabsTrigger value="assignments">Assignment Completion</TabsTrigger>
          <TabsTrigger value="questions">Question Performance</TabsTrigger>
        </TabsList>

        <TabsContent value="rankings">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Rank</TableHead>
                    <TableHead>Student</TableHead>
                    <TableHead>Batch</TableHead>
                    <TableHead>Exams</TableHead>
                    <TableHead>Avg Score</TableHead>
                    <TableHead>Passes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data?.rankings ?? []).map((r, i) => (
                    <TableRow key={r.studentId}>
                      <TableCell className="font-mono font-bold">#{i + 1}</TableCell>
                      <TableCell>
                        <p className="font-semibold">{r.studentName}</p>
                        <p className="text-xs text-muted-foreground">{r.studentCode}</p>
                      </TableCell>
                      <TableCell>{r.batch}</TableCell>
                      <TableCell>{r.examsTaken}</TableCell>
                      <TableCell><Badge variant="violet">{r.avgScore}%</Badge></TableCell>
                      <TableCell>{r.passCount}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="courses">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Code</TableHead>
                    <TableHead>Course</TableHead>
                    <TableHead>Attempts</TableHead>
                    <TableHead>Avg %</TableHead>
                    <TableHead>Pass Rate</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data?.courseResults ?? []).map((c) => (
                    <TableRow key={c.code}>
                      <TableCell className="font-mono">{c.code}</TableCell>
                      <TableCell className="font-medium">{c.title}</TableCell>
                      <TableCell>{c.attempts}</TableCell>
                      <TableCell>{c.avgPercentage}%</TableCell>
                      <TableCell>{c.passRate}%</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="chapters">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Chapter</TableHead>
                    <TableHead>Responses</TableHead>
                    <TableHead>Accuracy</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data?.chapterAccuracy ?? []).map((ch) => (
                    <TableRow key={ch.chapter}>
                      <TableCell className="font-medium">{ch.chapter}</TableCell>
                      <TableCell>{ch.attempts}</TableCell>
                      <TableCell><Badge variant="violet">{ch.accuracy}%</Badge></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="attendance">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Examination</TableHead>
                    <TableHead>Attended</TableHead>
                    <TableHead>Expected</TableHead>
                    <TableHead>Rate</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data?.examAttendance ?? []).map((e) => (
                    <TableRow key={e.examTitle}>
                      <TableCell className="font-medium">{e.examTitle}</TableCell>
                      <TableCell>{e.attended}</TableCell>
                      <TableCell>{e.expected}</TableCell>
                      <TableCell><Badge variant="success">{e.attendanceRate}%</Badge></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="assignments">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Assignment</TableHead>
                    <TableHead>Submitted</TableHead>
                    <TableHead>Expected</TableHead>
                    <TableHead>Completion</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data?.assignmentCompletion ?? []).map((a) => (
                    <TableRow key={a.title}>
                      <TableCell className="font-medium">{a.title}</TableCell>
                      <TableCell>{a.received}</TableCell>
                      <TableCell>{a.expected}</TableCell>
                      <TableCell><Badge variant="violet">{a.completionRate}%</Badge></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="questions">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Question</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Responses</TableHead>
                    <TableHead>Correctness</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data?.questionPerformance ?? []).map((q) => (
                    <TableRow key={q.questionId}>
                      <TableCell className="text-xs">{q.questionText}</TableCell>
                      <TableCell><Badge variant="outline">{q.type}</Badge></TableCell>
                      <TableCell>{q.responses}</TableCell>
                      <TableCell>{q.accuracy}%</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
