"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AdminSubnav } from "@/components/admin/admin-subnav";
import { CheckCircle2, Download } from "lucide-react";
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

interface SubmissionRow {
  id: string;
  submission_text: string | null;
  file_name: string | null;
  file_path: string | null;
  status: string;
  marks_obtained: number | null;
  feedback: string | null;
  submitted_at: string;
  assignments: {
    id: string;
    title: string;
    max_marks: number;
    courses: { code: string; title: string } | null;
  } | null;
  students: {
    student_id_code: string;
    profiles: { full_name: string; email: string } | null;
  } | null;
}

export default function AdminSubmissionsPage() {
  const [submissions, setSubmissions] = useState<SubmissionRow[]>([]);
  const [grading, setGrading] = useState<SubmissionRow | null>(null);
  const [marks, setMarks] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    const res = await fetch("/api/admin/submissions", { cache: "no-store" });
    if (res.ok) setSubmissions((await res.json()).submissions ?? []);
  }

  useEffect(() => {
    let active = true;
    fetch("/api/admin/submissions", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (active && d) setSubmissions(d.submissions ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function downloadFile(subId: string) {
    const res = await fetch(`/api/assignments/${subId}/reference?kind=submission`);
    const data = await res.json();
    if (data.url) window.open(data.url, "_blank", "noopener,noreferrer");
    else toast.error(data.error || "File unavailable.");
  }

  async function handleGrade(e: React.FormEvent) {
    e.preventDefault();
    if (!grading) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          submissionId: grading.id,
          marksObtained: Number(marks),
          feedback,
          status: "graded",
        }),
      });
      if (!res.ok) {
        toast.error("Failed to save grade.");
        return;
      }
      toast.success("Submission graded & student notified.");
      setGrading(null);
      load();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Assignment Submissions</h1>
        <p className="text-sm text-muted-foreground">
          Download student uploads, grade coursework, and deliver written feedback.
        </p>
      </div>

      <AdminSubnav
        items={[
          { label: "Assignments", href: "/admin/assignments" },
          { label: "Student Submissions", href: "/admin/submissions" },
        ]}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Submissions ({submissions.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {submissions.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<CheckCircle2 className="size-6" />}
                title="No assignment submissions yet"
                description="Student file uploads and responses will appear here."
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Assignment</TableHead>
                  <TableHead>Attachment</TableHead>
                  <TableHead>Marks</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {submissions.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>
                      <p className="font-semibold">{s.students?.profiles?.full_name}</p>
                      <p className="text-xs text-muted-foreground">{s.students?.student_id_code}</p>
                    </TableCell>
                    <TableCell>
                      <p className="font-medium">{s.assignments?.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {s.assignments?.courses?.code} • {formatDateTime(s.submitted_at)}
                      </p>
                    </TableCell>
                    <TableCell>
                      {s.file_path ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => downloadFile(s.id)}
                        >
                          <Download className="size-3.5" />
                          {s.file_name || "File"}
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">Text response</span>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {s.marks_obtained ?? "—"} / {s.assignments?.max_marks ?? 100}
                    </TableCell>
                    <TableCell>
                      <Badge variant={s.status === "graded" ? "success" : "warning"}>
                        {s.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="violet"
                        onClick={() => {
                          setGrading(s);
                          setMarks(Number(s.marks_obtained ?? 0));
                          setFeedback(s.feedback || "");
                        }}
                      >
                        Grade
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={Boolean(grading)} onOpenChange={(o) => !o && setGrading(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Grade Submission — {grading?.students?.profiles?.full_name}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleGrade} className="space-y-4">
            {grading?.submission_text ? (
              <div className="rounded-xl border border-border bg-secondary/40 p-3 text-sm whitespace-pre-wrap">
                {grading.submission_text}
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label>Marks Obtained (Max {grading?.assignments?.max_marks})</Label>
              <Input
                type="number"
                min={0}
                max={grading?.assignments?.max_marks}
                step="0.5"
                required
                value={marks}
                onChange={(e) => setMarks(Number(e.target.value))}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Teacher Feedback</Label>
              <Textarea
                rows={4}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Constructive evaluation notes..."
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setGrading(null)}>Cancel</Button>
              <Button type="submit" variant="violet" disabled={saving}>
                {saving ? "Saving..." : "Save Grade"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
