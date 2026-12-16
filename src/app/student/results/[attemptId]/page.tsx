"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Bookmark, CheckCircle2, Clock, Lock, XCircle } from "lucide-react";
import { AttemptDetailPieCharts } from "@/components/results/result-charts";
import { RichAiResponse } from "@/components/ai/rich-ai-response";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

interface BreakdownItem {
  questionId: string;
  questionText: string;
  questionType: string;
  subjectTitle: string;
  maxMarks: number;
  marksAwarded: number;
  isCorrect: boolean | null;
  requiresManualGrading: boolean;
  selectedOptionIds: string[];
  answerText: string | null;
  correctAnswer: string | null;
  explanation: string | null;
  evaluatorFeedback: string | null;
  options: Array<{ id: string; option_label: string; option_text: string; is_correct: boolean }>;
}

export default function StudentResultDetailPage() {
  const params = useParams<{ attemptId: string }>();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<{
    released: boolean;
    message?: string;
    attempt: {
      id: string;
      status: string;
      examTitle: string;
      totalMarks?: number;
      obtainedMarks?: number;
      percentage?: number;
      correctCount?: number;
      incorrectCount?: number;
      unansweredCount?: number;
      timeTakenSeconds?: number;
      passed?: boolean | null;
      adminRemarks?: string | null;
    };
    breakdown?: BreakdownItem[];
  } | null>(null);

  useEffect(() => {
    fetch(`/api/student/examinations/attempt/${params.attemptId}/result`, {
      cache: "no-store",
    })
      .then((r) => r.json())
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, [params.attemptId]);

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading examination report…</p>;
  }

  if (!data || !data.attempt) {
    return <p className="text-sm text-red-600">Result record unavailable.</p>;
  }

  if (!data.released) {
    return (
      <div className="space-y-4 max-w-xl mx-auto mt-10">
        <Card>
          <CardContent className="p-8 text-center space-y-3">
            <Lock className="mx-auto size-10 text-amber-500" />
            <h2 className="text-xl font-bold">{data.attempt.examTitle}</h2>
            <p className="text-sm text-muted-foreground">{data.message}</p>
            <Button variant="outline" asChild>
              <Link href="/student/results">Back to My Results</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const a = data.attempt;
  const breakdown = data.breakdown ?? [];
  const answeredTotal = (a.correctCount ?? 0) + (a.incorrectCount ?? 0);
  const accuracy =
    answeredTotal > 0 ? Math.round(((a.correctCount ?? 0) / answeredTotal) * 100) : 0;

  // Subject-wise aggregation
  const subjectStats = new Map<string, { earned: number; max: number }>();
  breakdown.forEach((b) => {
    const cur = subjectStats.get(b.subjectTitle) || { earned: 0, max: 0 };
    subjectStats.set(b.subjectTitle, {
      earned: cur.earned + Number(b.marksAwarded ?? 0),
      max: cur.max + Number(b.maxMarks ?? 0),
    });
  });

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Button variant="ghost" size="sm" asChild className="mb-1">
            <Link href="/student/results">
              <ArrowLeft className="size-4" />
              My Results
            </Link>
          </Button>
          <h1 className="text-2xl font-bold">{a.examTitle}</h1>
        </div>
        <Badge
          variant={
            a.status === "pending_evaluation"
              ? "warning"
              : a.passed
                ? "success"
                : "destructive"
          }
          className="px-3 py-1.5 text-sm"
        >
          {a.status === "pending_evaluation"
            ? "Pending Manual Grading"
            : a.passed
              ? "PASSED"
              : "NOT PASSED"}
        </Badge>
      </div>

      {/* Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Marks Obtained</p>
            <p className="text-2xl font-bold mt-1">
              {a.obtainedMarks} <span className="text-sm font-normal">/ {a.totalMarks}</span>
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Percentage &amp; Accuracy</p>
            <p className="text-2xl font-bold mt-1 text-indigo-600">
              {a.percentage}% <span className="text-xs text-muted-foreground">({accuracy}% acc)</span>
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Correct / Wrong / Skipped</p>
            <p className="text-xl font-bold mt-1">
              <span className="text-emerald-600">{a.correctCount}</span> /{" "}
              <span className="text-red-600">{a.incorrectCount}</span> /{" "}
              <span className="text-muted-foreground">{a.unansweredCount}</span>
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Time Taken</p>
            <p className="text-2xl font-bold mt-1 flex items-center gap-1.5">
              <Clock className="size-5 text-indigo-500" />
              {Math.floor((a.timeTakenSeconds ?? 0) / 60)}m {(a.timeTakenSeconds ?? 0) % 60}s
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Creative Pie, Donut & Radial Circle Analytics */}
      <AttemptDetailPieCharts
        obtainedMarks={Number(a.obtainedMarks ?? 0)}
        totalMarks={Number(a.totalMarks ?? 0)}
        percentage={Number(a.percentage ?? 0)}
        correctCount={Number(a.correctCount ?? 0)}
        incorrectCount={Number(a.incorrectCount ?? 0)}
        unansweredCount={Number(a.unansweredCount ?? 0)}
        pendingCount={breakdown.filter((b) => b.requiresManualGrading).length}
        subjectStats={Array.from(subjectStats.entries()).map(([subject, val]) => ({
          subject,
          earned: val.earned,
          max: val.max,
        }))}
      />

      {/* Question Breakdown */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold">Question Breakdown &amp; Explanations</h2>
        {breakdown.map((b, idx) => (
          <Card key={b.questionId}>
            <CardHeader className="pb-2 flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <Badge variant="violet">Q{idx + 1}</Badge>
                {b.requiresManualGrading ? (
                  <Badge variant="warning">Pending Evaluation</Badge>
                ) : b.isCorrect ? (
                  <Badge variant="success" className="gap-1">
                    <CheckCircle2 className="size-3" />+{b.marksAwarded}
                  </Badge>
                ) : (
                  <Badge variant="destructive" className="gap-1">
                    <XCircle className="size-3" />
                    {b.marksAwarded}
                  </Badge>
                )}
              </div>
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  const res = await fetch("/api/student/saved-questions", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ questionId: b.questionId }),
                  });
                  if (res.ok) toast.success("Question saved to Practice bookmarks.");
                }}
              >
                <Bookmark className="size-3.5" />
                Save
              </Button>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm">
              <p className="font-medium">{b.questionText}</p>
              {b.options?.length > 0 ? (
                <div className="grid gap-1.5 sm:grid-cols-2 text-xs">
                  {b.options.map((o) => {
                    const selected = b.selectedOptionIds.includes(o.id);
                    return (
                      <div
                        key={o.id}
                        className={`rounded-lg border px-3 py-2 ${
                          o.is_correct
                            ? "border-emerald-400 bg-emerald-50/70 font-semibold dark:bg-emerald-500/15"
                            : selected
                              ? "border-red-400 bg-red-50/70 dark:bg-red-500/15"
                              : "border-border text-muted-foreground"
                        }`}
                      >
                        ({o.option_label}) {o.option_text}
                        {selected ? " • Your Choice" : ""}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2 text-xs">
                  <div className="rounded-lg bg-secondary/70 p-3">
                    <p className="mb-1 font-semibold">Your Response:</p>
                    <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-xs">
                      {b.answerText || "Unanswered"}
                    </pre>
                  </div>
                  {b.correctAnswer ? (
                    <div className="rounded-lg bg-emerald-50/70 p-3 dark:bg-emerald-500/10">
                      <p className="mb-1 font-semibold text-emerald-700 dark:text-emerald-300">
                        Reference Answer:
                      </p>
                      <RichAiResponse content={b.correctAnswer} />
                    </div>
                  ) : null}
                </div>
              )}

              {b.explanation ? (
                <div className="rounded-lg border border-border/60 bg-secondary/30 p-3 text-xs">
                  <p className="mb-1 font-semibold text-indigo-700 dark:text-indigo-300">Explanation:</p>
                  <RichAiResponse content={b.explanation} />
                </div>
              ) : null}
              {b.evaluatorFeedback ? (
                <p className="text-xs text-indigo-700 dark:text-indigo-300">
                  <strong>Evaluator Feedback:</strong> {b.evaluatorFeedback}
                </p>
              ) : null}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
