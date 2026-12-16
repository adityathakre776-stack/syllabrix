"use client";

import { useEffect, useState } from "react";
import Papa from "papaparse";
import { toast } from "sonner";
import { AdminSubnav } from "@/components/admin/admin-subnav";
import { AdminResultsPieSummary } from "@/components/results/result-charts";
import { CheckCircle2, Download, GraduationCap } from "lucide-react";
import { exportReportTablePdf } from "@/lib/pdf/paper-export";
import { formatDateTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

interface AttemptRow {
  id: string;
  status: string;
  obtained_marks: number;
  total_marks: number;
  percentage: number;
  passed: boolean | null;
  submitted_at: string | null;
  time_taken_seconds: number;
  admin_remarks: string | null;
  examinations: {
    id: string;
    title: string;
    total_marks: number;
    passing_marks: number;
    results_published: boolean;
    courses: { code: string; title: string } | null;
  } | null;
  students: {
    student_id_code: string;
    batch: string | null;
    profiles: { full_name: string; email: string } | null;
  } | null;
  student_answers: Array<{
    id: string;
    question_id: string;
    selected_option_ids: string[];
    answer_text: string | null;
    is_correct: boolean | null;
    marks_awarded: number;
    requires_manual_grading: boolean;
    evaluator_feedback: string | null;
    questions: {
      question_text: string;
      question_type: string;
      marks: number;
      correct_answer: string | null;
    } | null;
  }>;
}

export default function AdminResultsPage() {
  const [attempts, setAttempts] = useState<AttemptRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<AttemptRow | null>(null);
  const [grades, setGrades] = useState<
    Record<string, { marksAwarded: number; feedback: string }>
  >({});
  const [adminRemarks, setAdminRemarks] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/examinations/evaluate", { cache: "no-store" });
      if (res.ok) setAttempts((await res.json()).attempts ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/admin/examinations/evaluate", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (active && d) setAttempts(d.attempts ?? []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function openEvaluate(att: AttemptRow) {
    setSelected(att);
    setAdminRemarks(att.admin_remarks || "");
    const init: Record<string, { marksAwarded: number; feedback: string }> = {};
    att.student_answers.forEach((a) => {
      init[a.id] = {
        marksAwarded: Number(a.marks_awarded ?? 0),
        feedback: a.evaluator_feedback || "",
      };
    });
    setGrades(init);
  }

  async function handleSaveEvaluation(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/examinations/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attemptId: selected.id,
          adminRemarks,
          grades: Object.entries(grades).map(([answerId, g]) => ({
            answerId,
            marksAwarded: Number(g.marksAwarded),
            isCorrect: Number(g.marksAwarded) > 0,
            feedback: g.feedback,
          })),
        }),
      });
      if (!res.ok) {
        toast.error("Failed to save evaluation.");
        return;
      }
      toast.success("Attempt evaluated and finalized.");
      setSelected(null);
      load();
    } finally {
      setSaving(false);
    }
  }

  function exportCsv() {
    const csv = Papa.unparse(
      attempts.map((a) => ({
        student_id: a.students?.student_id_code || "",
        student_name: a.students?.profiles?.full_name || "",
        examination: a.examinations?.title || "",
        course: a.examinations?.courses?.code || "",
        obtained_marks: a.obtained_marks,
        total_marks: a.total_marks,
        percentage: a.percentage,
        status: a.status,
        passed: a.passed === null ? "Pending" : a.passed ? "Pass" : "Fail",
        submitted_at: a.submitted_at || "",
      }))
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "syllabrix-examination-results.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function exportPdf() {
    exportReportTablePdf({
      title: "SYLLABRIX — Examination Results Report",
      subtitle: `Generated ${new Date().toLocaleString()}`,
      headers: ["Student ID", "Student", "Examination", "Score", "%", "Status", "Outcome"],
      rows: attempts.map((a) => [
        a.students?.student_id_code || "",
        a.students?.profiles?.full_name || "",
        a.examinations?.title || "",
        `${a.obtained_marks}/${a.total_marks}`,
        `${a.percentage}%`,
        a.status,
        a.passed === null ? "Pending" : a.passed ? "Pass" : "Fail",
      ]),
      fileName: "syllabrix-exam-results",
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Examination Results &amp; Evaluation</h1>
          <p className="text-sm text-muted-foreground">
            Review automated scores, grade descriptive/coding responses, and export scorecards.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportCsv} disabled={attempts.length === 0}>
            <Download className="size-4" />
            Export CSV
          </Button>
          <Button variant="violet" onClick={exportPdf} disabled={attempts.length === 0}>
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

      {!loading ? (
        <AdminResultsPieSummary
          attempts={attempts.map((a) => ({
            status: a.status,
            percentage: a.percentage,
            passed: a.passed,
            courseCode: a.examinations?.courses?.code,
          }))}
        />
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Submitted Attempts ({attempts.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <p className="p-8 text-center text-sm text-muted-foreground">Loading results…</p>
          ) : attempts.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<GraduationCap className="size-6" />}
                title="No examination submissions yet"
                description="Submitted attempts will appear here for evaluation and export."
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Examination</TableHead>
                  <TableHead>Score</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Submitted</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {attempts.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell>
                      <p className="font-semibold">{a.students?.profiles?.full_name}</p>
                      <p className="text-xs text-muted-foreground">{a.students?.student_id_code}</p>
                    </TableCell>
                    <TableCell>
                      <p className="font-medium">{a.examinations?.title}</p>
                      <p className="text-xs text-muted-foreground">{a.examinations?.courses?.code}</p>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {a.obtained_marks} / {a.total_marks} ({a.percentage}%)
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          a.status === "pending_evaluation"
                            ? "warning"
                            : a.passed
                              ? "success"
                              : "destructive"
                        }
                      >
                        {a.status === "pending_evaluation"
                          ? "Needs Grading"
                          : a.passed
                            ? "Passed"
                            : "Failed"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(a.submitted_at)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => openEvaluate(a)}>
                        <CheckCircle2 className="size-3.5" />
                        Evaluate
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={Boolean(selected)} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              Evaluate Submission — {selected?.students?.profiles?.full_name}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveEvaluation} className="space-y-4">
            <div className="max-h-96 overflow-y-auto space-y-3 pr-1">
              {selected?.student_answers.map((ans, idx) => (
                <div key={ans.id} className="rounded-xl border border-border p-4 space-y-2 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="violet">
                      Q{idx + 1} • {ans.questions?.question_type.toUpperCase()}
                    </Badge>
                    {ans.requires_manual_grading ? (
                      <Badge variant="warning">Manual Evaluation Required</Badge>
                    ) : (
                      <Badge variant={ans.is_correct ? "success" : "secondary"}>
                        Auto-graded
                      </Badge>
                    )}
                  </div>
                  <p className="font-medium">{ans.questions?.question_text}</p>
                  {ans.answer_text ? (
                    <div className="rounded-lg bg-secondary/70 p-3 text-xs font-mono whitespace-pre-wrap">
                      {ans.answer_text}
                    </div>
                  ) : null}
                  {ans.questions?.correct_answer ? (
                    <p className="text-xs text-muted-foreground">
                      <strong>Reference Key:</strong> {ans.questions.correct_answer}
                    </p>
                  ) : null}
                  <div className="grid gap-3 sm:grid-cols-3 pt-1">
                    <div className="space-y-1">
                      <Label className="text-xs">Marks (Max {ans.questions?.marks})</Label>
                      <Input
                        type="number"
                        step="0.5"
                        max={ans.questions?.marks}
                        value={grades[ans.id]?.marksAwarded ?? 0}
                        onChange={(e) =>
                          setGrades((prev) => ({
                            ...prev,
                            [ans.id]: {
                              ...prev[ans.id],
                              marksAwarded: Number(e.target.value),
                            },
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-xs">Feedback</Label>
                      <Input
                        value={grades[ans.id]?.feedback ?? ""}
                        onChange={(e) =>
                          setGrades((prev) => ({
                            ...prev,
                            [ans.id]: {
                              ...prev[ans.id],
                              feedback: e.target.value,
                            },
                          }))
                        }
                        placeholder="Optional evaluator comment"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-1">
              <Label>Overall Remarks</Label>
              <Textarea
                rows={2}
                value={adminRemarks}
                onChange={(e) => setAdminRemarks(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSelected(null)}>Cancel</Button>
              <Button type="submit" variant="violet" disabled={saving}>
                {saving ? "Saving..." : "Save & Finalize Score"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
