"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Bot, Download, Terminal, Upload } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import {
  CodeCompilerStudio,
  inferStudioLanguage,
} from "@/components/compiler/code-compiler-studio";
import { resolveCourseCompilerLanguage } from "@/lib/compiler/languages";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface AssignmentDetail {
  id: string;
  title: string;
  description: string | null;
  instructions: string | null;
  due_at: string;
  max_marks: number;
  allow_resubmission: boolean;
  allow_late_submission: boolean;
  reference_file_path: string | null;
  reference_file_name: string | null;
  courses: { code: string; title: string } | null;
}

interface SubmissionDetail {
  id: string;
  submission_text: string | null;
  file_name: string | null;
  file_path: string | null;
  status: string;
  marks_obtained: number | null;
  feedback: string | null;
  submitted_at: string;
}

export default function StudentAssignmentDetailPage() {
  const params = useParams<{ id: string }>();
  const [assignment, setAssignment] = useState<AssignmentDetail | null>(null);
  const [submission, setSubmission] = useState<SubmissionDetail | null>(null);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showCompiler, setShowCompiler] = useState(false);
  const [nowMs] = useState(() => Date.now());

  async function load() {
    const res = await fetch("/api/student/assignments", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    const asg = (data.assignments ?? []).find((a: AssignmentDetail) => a.id === params.id) || null;
    const sub =
      (data.submissions ?? []).find((s: { assignment_id: string }) => s.assignment_id === params.id) ||
      null;
    setAssignment(asg);
    setSubmission(sub);
    if (sub?.submission_text) setText(sub.submission_text);
  }

  useEffect(() => {
    let active = true;
    fetch("/api/student/assignments", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const asg =
          (data.assignments ?? []).find((a: AssignmentDetail) => a.id === params.id) || null;
        const sub =
          (data.submissions ?? []).find(
            (s: { assignment_id: string }) => s.assignment_id === params.id
          ) || null;
        setAssignment(asg);
        setSubmission(sub);
        if (sub?.submission_text) setText(sub.submission_text);
      });
    return () => {
      active = false;
    };
  }, [params.id]);

  async function downloadRef(kind: "reference" | "submission", targetId: string) {
    const res = await fetch(`/api/assignments/${targetId}/reference?kind=${kind}`);
    const data = await res.json();
    if (data.url) window.open(data.url, "_blank", "noopener,noreferrer");
    else toast.error(data.error || "File unavailable.");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!assignment) return;
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("assignmentId", assignment.id);
      fd.append("submissionText", text);
      if (file) fd.append("file", file);

      const res = await fetch("/api/student/assignments", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Submission failed.");
        return;
      }
      toast.success("Assignment submitted successfully!");
      setFile(null);
      load();
    } finally {
      setSubmitting(false);
    }
  }

  if (!assignment) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/student/assignments">
            <ArrowLeft className="size-4" />
            Back
          </Link>
        </Button>
        <p className="text-sm text-muted-foreground">Loading assignment details…</p>
      </div>
    );
  }

  const pastDue = nowMs > new Date(assignment.due_at).getTime();
  const canSubmit =
    (!pastDue || assignment.allow_late_submission) &&
    (!submission || assignment.allow_resubmission);

  return (
    <div className="space-y-6 max-w-4xl">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/student/assignments">
          <ArrowLeft className="size-4" />
          Back to Assignments
        </Link>
      </Button>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="violet">{assignment.courses?.code}</Badge>
            <span className="text-xs font-medium text-muted-foreground">
              Due: {formatDateTime(assignment.due_at)} • Max {assignment.max_marks} Marks
            </span>
          </div>
          <CardTitle className="mt-2 text-2xl">{assignment.title}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          {assignment.description ? <p>{assignment.description}</p> : null}
          {assignment.instructions ? (
            <div className="rounded-xl bg-secondary/50 p-4">
              <p className="font-semibold mb-1">Instructions</p>
              <p className="whitespace-pre-wrap text-muted-foreground">{assignment.instructions}</p>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2 pt-1">
            {assignment.reference_file_path ? (
              <Button
                variant="outline"
                onClick={() => downloadRef("reference", assignment.id)}
              >
                <Download className="size-4" />
                Download Reference ({assignment.reference_file_name})
              </Button>
            ) : null}
            <Button variant="outline" asChild>
              <Link href={`/student/ai-assistant?assignmentId=${assignment.id}`}>
                <Bot className="size-4 text-indigo-600" />
                Ask AI Tutor About This Assignment
              </Link>
            </Button>
            <Button
              type="button"
              variant={showCompiler ? "violet" : "outline"}
              onClick={() => setShowCompiler((v) => !v)}
            >
              <Terminal className="size-4 text-emerald-600" />
              {showCompiler ? "Hide Code Compiler" : "Test Code in Compiler & Debugger"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {showCompiler ? (
        <Card className="border-emerald-300/60 dark:border-emerald-500/30">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Terminal className="size-4 text-emerald-600" />
              Assignment Code Compiler &amp; Debugger
            </CardTitle>
          </CardHeader>
          <CardContent>
            <CodeCompilerStudio
              compact
              initialLanguage={
                resolveCourseCompilerLanguage(assignment.courses) ||
                inferStudioLanguage(`${assignment.title} ${assignment.instructions || ""}`, "c")
              }
              lockedLanguage={resolveCourseCompilerLanguage(assignment.courses)}
              allowAiDebug={true}
              useCodeLabel="Paste into Assignment Answer"
              onUseCode={(testedCode) => {
                setText((prev) =>
                  prev.trim()
                    ? `${prev.trim()}\n\n// Tested Solution:\n${testedCode}`
                    : testedCode
                );
                toast.success("Tested code inserted into your assignment submission box.");
              }}
            />
          </CardContent>
        </Card>
      ) : null}

      {submission ? (
        <Card className="border-indigo-200 dark:border-indigo-500/30">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">Your Submission</CardTitle>
              <Badge variant={submission.status === "graded" ? "success" : "warning"}>
                {submission.status}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-xs text-muted-foreground">
              Submitted on {formatDateTime(submission.submitted_at)}
            </p>
            {submission.file_path ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => downloadRef("submission", submission.id)}
              >
                <Download className="size-3.5" />
                {submission.file_name}
              </Button>
            ) : null}
            {submission.status === "graded" ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                <p className="font-bold text-emerald-800 dark:text-emerald-200">
                  Marks Awarded: {submission.marks_obtained} / {assignment.max_marks}
                </p>
                {submission.feedback ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    <strong>Teacher Feedback:</strong> {submission.feedback}
                  </p>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {canSubmit ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              {submission ? "Replace / Update Submission" : "Submit Your Work"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Written Notes / Answer (Optional if attaching file)</Label>
                <Textarea
                  rows={4}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Write your notes, explanation, or code snippet..."
                />
              </div>
              <div className="space-y-1.5">
                <Label>Upload PDF, DOCX, or Image (max 20MB)</Label>
                <Input
                  type="file"
                  accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,.txt"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              </div>
              <Button type="submit" variant="violet" disabled={submitting}>
                <Upload className="size-4" />
                {submitting
                  ? "Uploading..."
                  : submission
                    ? "Replace Submission"
                    : "Submit Assignment"}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-5 text-sm text-muted-foreground">
            Submissions are closed for this assignment.
          </CardContent>
        </Card>
      )}
    </div>
  );
}
