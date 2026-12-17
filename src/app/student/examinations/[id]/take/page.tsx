"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Send,
  Terminal,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  CodeCompilerStudio,
  inferStudioLanguage,
} from "@/components/compiler/code-compiler-studio";
import {
  type CompilerTestCaseSpec,
  type StudioLanguage,
  getDefaultStarterCode,
} from "@/lib/compiler/languages";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";

interface ExamQuestion {
  id: string;
  questionText: string;
  questionType: string;
  difficulty: string;
  imageUrl: string | null;
  codeSnippet: string | null;
  codeLanguage: string | null;
  lockedLanguage?: StudioLanguage | null;
  sampleTestCases?: CompilerTestCaseSpec[];
  marks: number;
  negativeMarks: number;
  options: Array<{ id: string; label: string; text: string; imageUrl: string | null }>;
}

interface AnswerState {
  selectedOptionIds: string[];
  answerText: string;
  isMarkedForReview: boolean;
}

const inflightExamStarts = new Map<
  string,
  Promise<{ status: number; ok: boolean; data: Record<string, unknown> }>
>();

function startExamOnce(examId: string) {
  const existing = inflightExamStarts.get(examId);
  if (existing) return existing;

  const req = fetch(`/api/student/examinations/${examId}/start`, {
    method: "POST",
  })
    .then(async (res) => {
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      return { status: res.status, ok: res.ok, data };
    })
    .finally(() => {
      inflightExamStarts.delete(examId);
    });

  inflightExamStarts.set(examId, req);
  return req;
}

export default function TakeExaminationPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [attempt, setAttempt] = useState<{
    id: string;
    title: string;
    courseCompilerLanguage?: StudioLanguage | null;
    instructions: string | null;
    expiresAt: string;
    totalMarks: number;
  } | null>(null);
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, AnswerState>>({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [savingStatus, setSavingStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [scratchCompilerOpen, setScratchCompilerOpen] = useState(false);
  const autoSubmittedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    async function initExam() {
      setLoading(true);
      try {
        const result = await startExamOnce(params.id);
        if (cancelled) return;

        const data = result.data as {
          error?: string;
          expiredAttemptId?: string;
          attempt?: {
            id: string;
            title: string;
            courseCompilerLanguage?: StudioLanguage | null;
            instructions: string | null;
            expiresAt: string;
            serverNow: string;
            totalMarks: number;
          };
          questions?: ExamQuestion[];
          savedAnswers?: Array<{
            question_id: string;
            selected_option_ids: string[] | null;
            answer_text: string | null;
            is_marked_for_review: boolean;
          }>;
        };

        if (!result.ok || !data.attempt) {
          if (data.expiredAttemptId) {
            await fetch(
              `/api/student/examinations/attempt/${data.expiredAttemptId}/submit`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ autoSubmitted: true }),
              }
            );
            router.replace(`/student/results/${data.expiredAttemptId}`);
            return;
          }
          setErrorMsg(data.error || "Unable to start examination.");
          return;
        }

        const qList = data.questions ?? [];
        setAttempt(data.attempt);
        setQuestions(qList);

        const initialMap: Record<string, AnswerState> = {};
        (data.savedAnswers ?? []).forEach((sa) => {
          initialMap[sa.question_id] = {
            selectedOptionIds: sa.selected_option_ids ?? [],
            answerText: sa.answer_text ?? "",
            isMarkedForReview: sa.is_marked_for_review ?? false,
          };
        });
        for (const q of qList) {
          if (!initialMap[q.id] && (q.questionType === "coding" || q.questionType === "sql")) {
            const lang =
              q.lockedLanguage ||
              data.attempt.courseCompilerLanguage ||
              inferStudioLanguage(q.codeLanguage || q.questionText, q.questionType === "sql" ? "sql" : "c");
            initialMap[q.id] = {
              selectedOptionIds: [],
              answerText: q.codeSnippet || getDefaultStarterCode(lang),
              isMarkedForReview: false,
            };
          }
        }
        setAnswers(initialMap);

        const serverOffset =
          new Date(data.attempt.serverNow).getTime() - Date.now();
        const remaining = Math.max(
          0,
          Math.floor(
            (new Date(data.attempt.expiresAt).getTime() - (Date.now() + serverOffset)) / 1000
          )
        );
        setSecondsLeft(remaining);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    initExam();
    return () => {
      cancelled = true;
    };
  }, [params.id, router]);

  const submitAttempt = useCallback(
    async (isAuto: boolean) => {
      if (!attempt || submitting) return;
      setSubmitting(true);
      try {
        const res = await fetch(
          `/api/student/examinations/attempt/${attempt.id}/submit`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ autoSubmitted: isAuto }),
          }
        );
        const d = await res.json();
        if (!res.ok) {
          toast.error(d.error || "Submission failed.");
          setSubmitting(false);
          return;
        }
        toast.success(
          isAuto
            ? "Time expired — examination submitted automatically."
            : "Examination submitted successfully!"
        );
        router.replace(`/student/results/${attempt.id}`);
      } catch {
        setSubmitting(false);
      }
    },
    [attempt, router, submitting]
  );

  // Server-anchored countdown timer
  useEffect(() => {
    if (!attempt || loading) return;
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            submitAttempt(true);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [attempt, loading, submitAttempt]);

  async function persistAnswer(questionId: string, state: AnswerState) {
    if (!attempt) return;
    setSavingStatus("saving");
    try {
      const res = await fetch(
        `/api/student/examinations/attempt/${attempt.id}/answer`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            questionId,
            selectedOptionIds: state.selectedOptionIds,
            answerText: state.answerText,
            isMarkedForReview: state.isMarkedForReview,
          }),
        }
      );
      if (res.status === 409) {
        submitAttempt(true);
        return;
      }
      setSavingStatus("saved");
    } catch {
      setSavingStatus("idle");
    }
  }

  function updateAnswer(questionId: string, next: Partial<AnswerState>, immediateSave = false) {
    setAnswers((prev) => {
      const current = prev[questionId] || {
        selectedOptionIds: [],
        answerText: "",
        isMarkedForReview: false,
      };
      const merged = { ...current, ...next };
      if (immediateSave) {
        persistAnswer(questionId, merged);
      }
      return { ...prev, [questionId]: merged };
    });
  }

  // Periodic background auto-save for text/code questions
  const currentQuestion = questions[currentIdx];
  useEffect(() => {
    if (!currentQuestion || !attempt) return;
    const state = answers[currentQuestion.id];
    if (!state) return;
    const isText = ["fill_blank", "short_answer", "long_answer", "coding", "sql"].includes(
      currentQuestion.questionType
    );
    if (!isText) return;
    const timer = setTimeout(() => {
      persistAnswer(currentQuestion.id, state);
    }, 750);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answers, currentIdx]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-sm text-muted-foreground">Initializing secure examination session…</p>
      </div>
    );
  }

  if (errorMsg || !attempt || questions.length === 0) {
    return (
      <Card className="mx-auto max-w-lg mt-12">
        <CardContent className="p-8 text-center space-y-4">
          <AlertTriangle className="mx-auto size-10 text-amber-500" />
          <h2 className="text-lg font-bold">Cannot Open Examination</h2>
          <p className="text-sm text-muted-foreground">
            {errorMsg || "No questions available."}
          </p>
          <Button onClick={() => router.push("/student/examinations")}>
            Back to Examinations
          </Button>
        </CardContent>
      </Card>
    );
  }

  const qState = answers[currentQuestion.id] || {
    selectedOptionIds: [],
    answerText: "",
    isMarkedForReview: false,
  };

  const answeredCount = questions.filter((q) => {
    const a = answers[q.id];
    return a && (a.selectedOptionIds.length > 0 || a.answerText.trim().length > 0);
  }).length;
  const markedCount = questions.filter((q) => answers[q.id]?.isMarkedForReview).length;

  const hrs = Math.floor(secondsLeft / 3600);
  const mins = Math.floor((secondsLeft % 3600) / 60);
  const secs = secondsLeft % 60;
  const timeStr = `${hrs > 0 ? `${String(hrs).padStart(2, "0")}:` : ""}${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

  const isSingleOption =
    currentQuestion.questionType === "mcq" ||
    currentQuestion.questionType === "true_false" ||
    currentQuestion.questionType === "image_based";
  const isMultiSelect = currentQuestion.questionType === "multi_select";

  return (
    <div className="space-y-5">
      {/* Top Examination Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card px-5 py-3.5 shadow-xs">
        <div>
          <h1 className="text-base font-bold sm:text-lg">{attempt.title}</h1>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span>
              Answered {answeredCount} of {questions.length}
            </span>
            <span>•</span>
            <span>
              {savingStatus === "saving"
                ? "Auto-saving..."
                : savingStatus === "saved"
                  ? "All responses saved"
                  : "Auto-save active"}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div
            className={cn(
              "flex items-center gap-2 rounded-xl px-3.5 py-2 font-mono text-sm font-bold",
              secondsLeft <= 120
                ? "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300"
                : "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200"
            )}
          >
            <Clock className="size-4" />
            <span>{timeStr}</span>
          </div>

          <Button variant="violet" onClick={() => setConfirmOpen(true)} disabled={submitting}>
            <Send className="size-4" />
            Submit Exam
          </Button>
        </div>
      </div>

      <Progress value={(answeredCount / questions.length) * 100} />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Question Canvas */}
        <Card className="lg:col-span-8 flex flex-col">
          <CardHeader className="border-b border-border flex flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Badge variant="violet">
                Question {currentIdx + 1} of {questions.length}
              </Badge>
              <Badge variant="outline">
                {currentQuestion.questionType.replace("_", " ").toUpperCase()}
              </Badge>
            </div>
            <span className="font-mono text-xs text-muted-foreground">
              +{currentQuestion.marks}
              {currentQuestion.negativeMarks > 0
                ? ` / -${currentQuestion.negativeMarks}`
                : ""}{" "}
              marks
            </span>
          </CardHeader>

          <CardContent className="flex-1 p-6 space-y-5">
            <p className="text-base font-medium leading-relaxed text-foreground whitespace-pre-wrap">
              {currentQuestion.questionText}
            </p>

            {currentQuestion.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={currentQuestion.imageUrl}
                alt="Question visual"
                className="max-h-72 rounded-xl border border-border object-contain"
              />
            ) : null}

            {currentQuestion.codeSnippet ? (
              <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs font-mono text-slate-100">
                {currentQuestion.codeSnippet}
              </pre>
            ) : null}

            {/* Options */}
            {(isSingleOption || isMultiSelect) && currentQuestion.options.length > 0 ? (
              <div className="space-y-2.5">
                {currentQuestion.options.map((opt) => {
                  const selected = qState.selectedOptionIds.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        const nextIds = isSingleOption
                          ? [opt.id]
                          : selected
                            ? qState.selectedOptionIds.filter((id) => id !== opt.id)
                            : [...qState.selectedOptionIds, opt.id];
                        updateAnswer(
                          currentQuestion.id,
                          { selectedOptionIds: nextIds },
                          true
                        );
                      }}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-xl border px-4 py-3.5 text-left text-sm transition-all cursor-pointer",
                        selected
                          ? "border-indigo-600 bg-indigo-50/70 font-medium text-foreground ring-1 ring-indigo-600 dark:bg-indigo-500/15"
                          : "border-border hover:bg-secondary/60"
                      )}
                    >
                      {isMultiSelect ? (
                        <Checkbox checked={selected} />
                      ) : (
                        <span
                          className={cn(
                            "flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold",
                            selected
                              ? "border-indigo-600 bg-indigo-600 text-white"
                              : "border-border text-muted-foreground"
                          )}
                        >
                          {opt.label}
                        </span>
                      )}
                      <span>{opt.text}</span>
                    </button>
                  );
                })}
              </div>
            ) : currentQuestion.questionType === "fill_blank" ? (
              <Input
                value={qState.answerText}
                onChange={(e) =>
                  updateAnswer(currentQuestion.id, { answerText: e.target.value })
                }
                placeholder="Type your exact answer..."
              />
            ) : currentQuestion.questionType === "coding" || currentQuestion.questionType === "sql" ? (
              <div className="space-y-3">
                {currentQuestion.sampleTestCases && currentQuestion.sampleTestCases.length > 0 ? (
                  <div className="grid gap-2.5 rounded-xl border border-indigo-200/70 bg-indigo-50/40 p-3 text-xs sm:grid-cols-2 dark:border-indigo-500/20 dark:bg-indigo-950/20">
                    <div>
                      <p className="mb-1 font-semibold text-indigo-800 dark:text-indigo-200">
                        Sample Input (stdin)
                      </p>
                      <pre className="overflow-x-auto rounded-lg border border-border/60 bg-background p-2 font-mono text-[11px]">
                        {currentQuestion.sampleTestCases[0].stdin || "(no stdin input required)"}
                      </pre>
                    </div>
                    <div>
                      <p className="mb-1 font-semibold text-emerald-700 dark:text-emerald-300">
                        Expected Output (stdout)
                      </p>
                      <pre className="overflow-x-auto rounded-lg border border-border/60 bg-background p-2 font-mono text-[11px]">
                        {currentQuestion.sampleTestCases[0].expectedOutput || "(free output)"}
                      </pre>
                    </div>
                  </div>
                ) : null}
                <CodeCompilerStudio
                  key={currentQuestion.id}
                  compact
                  value={qState.answerText}
                  onChange={(nextCode) =>
                    updateAnswer(currentQuestion.id, { answerText: nextCode })
                  }
                  initialLanguage={inferStudioLanguage(
                    currentQuestion.codeLanguage || currentQuestion.questionText,
                    currentQuestion.questionType === "sql" ? "sql" : "c"
                  )}
                  lockedLanguage={
                    currentQuestion.lockedLanguage ||
                    attempt.courseCompilerLanguage ||
                    (currentQuestion.questionType === "sql" ? "sql" : null)
                  }
                  initialStdin={currentQuestion.sampleTestCases?.[0]?.stdin ?? ""}
                  initialTestCases={currentQuestion.sampleTestCases}
                  allowAiDebug={false}
                />
                <p className="text-[11px] text-muted-foreground">
                  Your code is automatically saved as your exam answer. Click{" "}
                  <strong>Compile &amp; Run</strong> or <strong>Check Tests</strong> to validate your output in real time.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <Textarea
                  rows={5}
                  value={qState.answerText}
                  onChange={(e) =>
                    updateAnswer(currentQuestion.id, { answerText: e.target.value })
                  }
                  placeholder="Write your detailed answer..."
                />
                {(currentQuestion.questionType === "short_answer" ||
                  currentQuestion.questionType === "long_answer") && (
                  <div className="space-y-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setScratchCompilerOpen((v) => !v)}
                    >
                      <Terminal className="size-3.5 text-emerald-600" />
                      {scratchCompilerOpen
                        ? "Hide Code Compiler"
                        : "Open Real-Time Code Compiler & Debugger"}
                    </Button>
                    {scratchCompilerOpen ? (
                      <CodeCompilerStudio
                        compact
                        initialLanguage={
                          attempt.courseCompilerLanguage ||
                          inferStudioLanguage(currentQuestion.questionText, "c")
                        }
                        lockedLanguage={attempt.courseCompilerLanguage || null}
                        allowAiDebug={false}
                        useCodeLabel="Copy Tested Code to Answer"
                        onUseCode={(testedCode) => {
                          updateAnswer(
                            currentQuestion.id,
                            { answerText: testedCode },
                            true
                          );
                          toast.success("Copied tested code into your exam answer.");
                        }}
                      />
                    ) : null}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <div className="flex gap-2">
                <Button
                  variant={qState.isMarkedForReview ? "violet" : "outline"}
                  size="sm"
                  onClick={() =>
                    updateAnswer(
                      currentQuestion.id,
                      { isMarkedForReview: !qState.isMarkedForReview },
                      true
                    )
                  }
                >
                  <Bookmark className="size-3.5" />
                  {qState.isMarkedForReview ? "Marked for Review" : "Mark for Review"}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    updateAnswer(
                      currentQuestion.id,
                      { selectedOptionIds: [], answerText: "" },
                      true
                    )
                  }
                >
                  Clear Response
                </Button>
              </div>

              <div className="flex gap-2">
                <Button
                  variant="outline"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                >
                  <ChevronLeft className="size-4" />
                  Previous
                </Button>
                <Button
                  variant="default"
                  disabled={currentIdx >= questions.length - 1}
                  onClick={() =>
                    setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))
                  }
                >
                  Next
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Navigation Palette */}
        <Card className="lg:col-span-4 h-fit">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Question Navigation Palette</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const st = answers[q.id];
                const isAnswered =
                  st && (st.selectedOptionIds.length > 0 || st.answerText.trim().length > 0);
                const isMarked = st?.isMarkedForReview;
                const isCurrent = idx === currentIdx;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={cn(
                      "flex h-10 items-center justify-center rounded-lg border text-xs font-bold transition-all cursor-pointer",
                      isCurrent && "ring-2 ring-indigo-600 ring-offset-1",
                      isMarked
                        ? "border-amber-400 bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200"
                        : isAnswered
                          ? "border-emerald-400 bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200"
                          : "border-border bg-secondary/50 text-muted-foreground hover:bg-secondary"
                    )}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5 border-t border-border pt-3 text-xs text-muted-foreground">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span className="size-3 rounded bg-emerald-400 inline-block" />
                  Answered
                </span>
                <span className="font-mono">{answeredCount}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span className="size-3 rounded bg-amber-400 inline-block" />
                  Marked for Review
                </span>
                <span className="font-mono">{markedCount}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span className="size-3 rounded bg-secondary border border-border inline-block" />
                  Unanswered
                </span>
                <span className="font-mono">{questions.length - answeredCount}</span>
              </div>
            </div>

            {attempt.instructions ? (
              <div className="rounded-xl bg-secondary/50 p-3 text-xs text-muted-foreground">
                <strong className="text-foreground">Instructions:</strong> {attempt.instructions}
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* Submit Confirmation Dialog */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submit Examination?</DialogTitle>
            <DialogDescription>
              You have answered {answeredCount} of {questions.length} questions (
              {markedCount} marked for review). Once submitted, answers cannot be edited.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              Continue Reviewing
            </Button>
            <Button
              variant="violet"
              disabled={submitting}
              onClick={() => submitAttempt(false)}
            >
              <CheckCircle2 className="size-4" />
              {submitting ? "Submitting..." : "Confirm & Submit"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
