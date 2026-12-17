"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AdminSubnav } from "@/components/admin/admin-subnav";
import {
  AlertCircle,
  BookMarked,
  Check,
  CheckCheck,
  ClipboardCheck,
  Download,
  Eye,
  FileText,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  UploadCloud,
  Users,
  Wand2,
  X,
} from "lucide-react";
import { extractDocumentContent } from "@/lib/extractors/client-extract";
import { exportQuestionPaperPdf } from "@/lib/pdf/paper-export";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

type OutputMode = "practice" | "assignment" | "test" | "paper";

interface DraftQuestion {
  tempId: string;
  questionType:
    | "mcq"
    | "multi_select"
    | "true_false"
    | "fill_blank"
    | "short_answer"
    | "long_answer"
    | "coding"
    | "sql"
    | "image_based";
  difficulty: "easy" | "medium" | "hard";
  questionText: string;
  marks: number;
  negativeMarks: number;
  options: Array<{ optionLabel: string; optionText: string; isCorrect: boolean }>;
  correctAnswer: string;
  explanation: string;
  codeLanguage?: string;
  codeSnippet?: string;
  sampleStdin?: string;
  expectedOutput?: string;
  testCases?: Array<{ name: string; stdin: string; expectedOutput: string }>;
  reviewStatus: "pending" | "approved" | "rejected";
}

interface StudentPick {
  id: string;
  student_id_code: string;
  profiles: { full_name: string };
  enrollments: Array<{
    course_id: string;
    courses: { id: string; code: string; title: string } | null;
  }>;
}

const OUTPUT_MODES: Array<{
  id: OutputMode;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "practice", label: "Practice Set", desc: "Instant answers & unlimited drills", icon: Sparkles },
  { id: "test", label: "Test / Exam", desc: "Timed test assigned individually or by course", icon: ClipboardCheck },
  { id: "assignment", label: "Assignment", desc: "Problem sheet & file submission deadline", icon: BookMarked },
  { id: "paper", label: "Question Paper", desc: "Bank + printable PDF paper", icon: FileText },
];

export default function AdminAiGeneratorPage() {
  const router = useRouter();
  const [aiStatus, setAiStatus] = useState<{
    configured: boolean;
    provider: string | null;
    model: string | null;
    reason?: string;
  } | null>(null);

  const [courses, setCourses] = useState<Array<{ id: string; code: string; title: string }>>([]);
  const [subjects, setSubjects] = useState<
    Array<{ id: string; course_id: string; code: string; title: string }>
  >([]);
  const [students, setStudents] = useState<StudentPick[]>([]);

  const [courseId, setCourseId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [outputMode, setOutputMode] = useState<OutputMode>("test");
  const [extractionMode, setExtractionMode] = useState<"verbatim" | "synthesize">("verbatim");

  // Extraction state
  const [fileName, setFileName] = useState("");
  const [fileMime, setFileMime] = useState("");
  const [imageBase64, setImageBase64] = useState<string | undefined>();
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [extractionMethod, setExtractionMethod] = useState<
    "pdfjs" | "tesseract_ocr" | "mammoth_docx" | "plain_text" | "multimodal_ai" | "manual"
  >("plain_text");
  const [extractedText, setExtractedText] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [extractStatus, setExtractStatus] = useState("");
  const [extractPct, setExtractPct] = useState(0);

  // Generation options
  const [options, setOptions] = useState({
    mcqCount: 5,
    descriptiveCount: 2,
    codingCount: 1,
    easyPct: 30,
    mediumPct: 50,
    hardPct: 20,
    totalMarks: 40,
    language: "English",
    includeAnswerKey: true,
    includeExplanations: true,
  });

  // Review + Publish state
  const [generating, setGenerating] = useState(false);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<DraftQuestion[]>([]);
  const [publishing, setPublishing] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const [publishTitle, setPublishTitle] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [dueAt, setDueAt] = useState(() => {
    const next = new Date(Date.now() + 7 * 86_400_000 - new Date().getTimezoneOffset() * 60_000);
    return next.toISOString().slice(0, 16);
  });
  const [assignedStudentIds, setAssignedStudentIds] = useState<string[]>([]);
  const [studentScopeFilter, setStudentScopeFilter] = useState<"course" | "all">("course");

  const [paperMeta, setPaperMeta] = useState({
    institutionName: "SYLLABRIX Institute",
    title: "Generated Assessment Paper",
    durationMinutes: 60,
    instructions: "Answer all questions carefully. Figures to the right indicate marks.",
  });

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/admin/ai/generate-paper").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/admin/courses").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/admin/subjects").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/admin/students").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([aiData, cData, sData, stData]) => {
        if (!active) return;
        if (aiData) setAiStatus(aiData.aiStatus ?? null);
        const cl = cData?.courses ?? [];
        const sl = sData?.subjects ?? [];
        setCourses(cl);
        setSubjects(sl);
        setStudents(stData?.students ?? []);
        if (cl.length > 0) {
          setCourseId(cl[0].id);
          const s = sl.find((x: { course_id: string }) => x.course_id === cl[0].id);
          if (s) setSubjectId(s.id);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleFileSelect(file: File) {
    setExtracting(true);
    setExtractPct(5);
    setExtractStatus("Reading file...");
    setFileName(file.name);
    setFileMime(file.type);
    setImageBase64(undefined);
    setImagePreviewUrl(null);

    try {
      if (file.type.startsWith("image/")) {
        setExtractionMode("verbatim");
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(new Error("Could not read image"));
          reader.readAsDataURL(file);
        });
        setImagePreviewUrl(dataUrl);
        const b64 = dataUrl.split(",")[1];
        if (b64) setImageBase64(b64);

        // When AI Vision is configured, skip lossy Tesseract OCR so symbols like '*' stay 100% pure pixels
        if (aiStatus?.configured !== false) {
          setExtractionMethod("multimodal_ai");
          setExtractedText("");
          toast.success(
            `Image "${file.name}" attached — ready for Python OpenCV + Vision AI verbatim extraction.`
          );
          return;
        }
      }

      const result = await extractDocumentContent(file, (status, pct) => {
        setExtractStatus(status);
        setExtractPct(pct);
      });
      setExtractedText(result.text);
      setExtractionMethod(result.method);
      toast.success(
        `Extracted ${result.text.length} chars (${result.pageCount} page${result.pageCount === 1 ? "" : "s"}${result.ocrUsed ? ", OCR" : ""}).`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Extraction failed.");
    } finally {
      setExtracting(false);
    }
  }

  async function handleGenerate() {
    if (!courseId) {
      toast.error("Select a target Course first.");
      return;
    }
    if (extractedText.trim().length < 10 && !imageBase64) {
      toast.error("Paste source text/MCQs (10+ characters) or upload a PDF, image, or document.");
      return;
    }
    setGenerating(true);
    try {
      const res = await fetch("/api/admin/ai/generate-paper", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId,
          subjectId: subjectId || null,
          outputMode,
          extractionMode,
          sourceFileName: fileName || "Pasted Source Text",
          sourceMimeType: fileMime || "text/plain",
          extractionMethod,
          extractedText: extractedText.trim(),
          ...options,
          ...(imageBase64 && fileMime ? { imageBase64, imageMimeType: fileMime } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "AI extraction failed.");
        return;
      }

      setActiveJobId(data.job?.id ?? null);
      const qList: DraftQuestion[] = ((data.job?.generated_questions ?? []) as DraftQuestion[]).map(
        (q) => ({
          ...q,
          reviewStatus: q.reviewStatus === "rejected" ? "rejected" : "approved",
        })
      );
      setDrafts(qList);

      const courseCode = courses.find((c) => c.id === courseId)?.code || "Course";
      const modeTitle =
        outputMode === "practice"
          ? "Practice Drill"
          : outputMode === "assignment"
            ? "Assignment"
            : outputMode === "test"
              ? "Assessment Test"
              : "Question Paper";
      if (!publishTitle) {
        setPublishTitle(`${courseCode} — ${modeTitle}`);
      }

      if (data.aiConfigured === false) {
        toast.info(data.message);
      } else {
        toast.success(
          `Extracted ${qList.length} item(s)${data.pythonPreprocessed ? " via Python OpenCV + Vision AI" : ""}.`
        );
      }
    } finally {
      setGenerating(false);
    }
  }

  function updateDraft(tempId: string, patch: Partial<DraftQuestion>) {
    setDrafts((prev) =>
      prev.map((d) => (d.tempId === tempId ? { ...d, ...patch } : d))
    );
  }

  function addManualDraft() {
    setDrafts((prev) => [
      ...prev,
      {
        tempId: `manual-${Date.now()}`,
        questionType: "mcq",
        difficulty: "medium",
        questionText: "",
        marks: 1,
        negativeMarks: 0,
        options: [
          { optionLabel: "A", optionText: "", isCorrect: true },
          { optionLabel: "B", optionText: "", isCorrect: false },
          { optionLabel: "C", optionText: "", isCorrect: false },
          { optionLabel: "D", optionText: "", isCorrect: false },
        ],
        correctAnswer: "",
        explanation: "",
        reviewStatus: "approved",
      },
    ]);
  }

  const approvedDrafts = drafts.filter((d) => d.reviewStatus === "approved");

  async function handleApproveAndPublish() {
    if (!courseId) {
      toast.error("Select a Course first.");
      return;
    }
    if (approvedDrafts.length === 0) {
      toast.error("Approve at least one question before publishing.");
      return;
    }

    const courseCode = courses.find((c) => c.id === courseId)?.code || "Course";
    const resolvedTitle =
      publishTitle.trim() || `${courseCode} — ${OUTPUT_MODES.find((m) => m.id === outputMode)?.label}`;

    setPublishing(true);
    try {
      const res = await fetch("/api/admin/ai/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId,
          subjectId: subjectId || null,
          jobId: activeJobId,
          outputMode,
          title: resolvedTitle,
          durationMinutes,
          dueAt: outputMode === "assignment" ? dueAt : null,
          assignedStudentIds,
          questions: approvedDrafts,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast.error(d.error || "Publish failed.");
        return;
      }

      toast.success(
        `Published (${d.code}) with ${d.savedQuestionCount} questions!`
      );
      router.push(d.redirectTo || "/admin/examinations");
    } finally {
      setPublishing(false);
    }
  }

  function handleExportPdf() {
    const items = approvedDrafts.length > 0 ? approvedDrafts : drafts;
    if (items.length === 0) {
      toast.error("No questions available to export.");
      return;
    }
    const course = courses.find((c) => c.id === courseId);
    const subject = subjects.find((s) => s.id === subjectId);
    exportQuestionPaperPdf({
      institutionName: paperMeta.institutionName,
      title: publishTitle || paperMeta.title,
      courseName: course ? `${course.code} — ${course.title}` : "Course",
      subjectName: subject ? `${subject.code} — ${subject.title}` : "Core Topics",
      durationMinutes,
      totalMarks: items.reduce((s, q) => s + Number(q.marks || 1), 0),
      instructions: paperMeta.instructions,
      includeAnswerKey: options.includeAnswerKey,
      questions: items.map((q) => ({
        sectionTitle:
          q.questionType === "mcq" || q.questionType === "true_false"
            ? "Section A — Objective Questions"
            : "Section B — Descriptive & Applied Questions",
        questionText: q.questionText,
        questionType: q.questionType,
        marks: q.marks,
        options: q.options,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
      })),
    });
  }

  const courseSubjects = subjects.filter((s) => s.course_id === courseId);
  const visibleStudents = students.filter((st) =>
    studentScopeFilter === "course" && courseId
      ? st.enrollments.some((e) => e.course_id === courseId)
      : true
  );

  return (
    <div className="space-y-6 syllabrix-fade-up">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Wand2 className="size-6 text-indigo-600" />
            AI Agent Studio — Extract, Review &amp; Publish
          </h1>
          <p className="text-sm text-muted-foreground">
            Paste MCQs/text or upload PDF, Image, DOCX, or screenshots. Review answers side-by-side and publish as Practice, Assignment, Test, or Paper with auto-generated IDs.
          </p>
        </div>
        {aiStatus ? (
          <Badge variant={aiStatus.configured ? "success" : "warning"} className="px-3 py-1.5">
            {aiStatus.configured ? "AI Studio Ready" : "OCR & Manual Mode"}
          </Badge>
        ) : null}
      </div>

      <AdminSubnav
        items={[
          { label: "Paper Builder", href: "/admin/paper-builder" },
          { label: "Question Bank", href: "/admin/question-bank" },
          { label: "AI Agent Studio", href: "/admin/ai-generator" },
        ]}
      />

      {aiStatus && !aiStatus.configured ? (
        <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <p className="text-xs">
            No AI provider key configured on server. PDF/OCR extraction and deterministic MCQ parsing remain active.
          </p>
        </div>
      ) : null}

      {/* Top Mode & Config Controls */}
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="grid gap-3 sm:grid-cols-4">
            {OUTPUT_MODES.map((m) => {
              const Icon = m.icon;
              const active = outputMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setOutputMode(m.id)}
                  className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all ${
                    active
                      ? "border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500 dark:bg-indigo-500/15"
                      : "border-border bg-background hover:bg-secondary/50"
                  }`}
                >
                  <Icon
                    className={`mt-0.5 size-4 shrink-0 ${
                      active ? "text-indigo-600 dark:text-indigo-400" : "text-muted-foreground"
                    }`}
                  />
                  <div>
                    <p className="text-xs font-bold text-foreground">{m.label}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{m.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="space-y-1 lg:col-span-2">
              <Label className="text-xs">Course *</Label>
              <Select
                value={courseId}
                onValueChange={(v) => {
                  setCourseId(v);
                  const s = subjects.find((x) => x.course_id === v);
                  setSubjectId(s?.id || "");
                  setAssignedStudentIds([]);
                }}
              >
                <SelectTrigger><SelectValue placeholder="Choose course" /></SelectTrigger>
                <SelectContent>
                  {courses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.code} — {c.title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Subject (Auto if blank)</Label>
              <Select value={subjectId || "auto"} onValueChange={(v) => setSubjectId(v === "auto" ? "" : v)}>
                <SelectTrigger><SelectValue placeholder="Auto-select" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Auto-create / First</SelectItem>
                  {courseSubjects.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">AI Mode</Label>
              <Select
                value={extractionMode}
                onValueChange={(v) => setExtractionMode(v as "verbatim" | "synthesize")}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="verbatim">Extract Verbatim (Exact Code &amp; Patterns)</SelectItem>
                  <SelectItem value="synthesize">Generate New Mixed Questions</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">MCQs</Label>
              <Input
                type="number"
                min={0}
                max={50}
                disabled={extractionMode === "verbatim"}
                value={options.mcqCount}
                onChange={(e) => setOptions({ ...options, mcqCount: Number(e.target.value) })}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Descriptive</Label>
              <Input
                type="number"
                min={0}
                max={30}
                disabled={extractionMode === "verbatim"}
                value={options.descriptiveCount}
                onChange={(e) =>
                  setOptions({ ...options, descriptiveCount: Number(e.target.value) })
                }
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Side-by-Side Split-Screen Workbench */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* LEFT PANE: Source Text / File / Image Screenshot Side-by-Side */}
        <Card className="flex flex-col lg:col-span-5">
          <CardHeader className="border-b border-border/60 pb-3">
            <CardTitle className="text-base">1. Source Material (Text, Image, File)</CardTitle>
            <CardDescription>
              Keep source visible side-by-side while verifying AI questions &amp; answers.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1 space-y-4 p-5">
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-border bg-secondary/40 p-5 text-center transition-colors hover:border-indigo-400">
              <UploadCloud className="mb-2 size-7 text-indigo-600" />
              <span className="text-sm font-semibold">
                {fileName || "Upload PDF, Screenshot Image, DOCX, or TXT"}
              </span>
              <span className="mt-1 text-xs text-muted-foreground">
                Supports OCR, PDF.js text extraction, and Vision AI
              </span>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.txt,.md"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileSelect(f);
                }}
              />
            </label>

            {extracting ? (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>{extractStatus}</span>
                  <span>{extractPct}%</span>
                </div>
                <Progress value={extractPct} />
              </div>
            ) : null}

            {imagePreviewUrl ? (
              <div className="overflow-hidden rounded-xl border border-border bg-secondary/20 p-2">
                <Image
                  src={imagePreviewUrl}
                  alt="Uploaded question image"
                  width={600}
                  height={360}
                  unoptimized
                  className="max-h-56 w-full rounded-lg object-contain"
                />
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label className="text-xs">Source Text / Pasted MCQs / Notes</Label>
              <Textarea
                rows={12}
                value={extractedText}
                onChange={(e) => setExtractedText(e.target.value)}
                placeholder="Paste raw MCQs, textbook notes, programming code problems, or extracted OCR text here..."
                className="font-mono text-xs leading-relaxed"
              />
            </div>

            <div className="flex flex-wrap gap-4 text-xs">
              <label className="flex cursor-pointer items-center gap-2">
                <Checkbox
                  checked={options.includeAnswerKey}
                  onCheckedChange={(v) =>
                    setOptions({ ...options, includeAnswerKey: Boolean(v) })
                  }
                />
                <span>Include Answer Key</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <Checkbox
                  checked={options.includeExplanations}
                  onCheckedChange={(v) =>
                    setOptions({ ...options, includeExplanations: Boolean(v) })
                  }
                />
                <span>Include Explanations</span>
              </label>
            </div>

            <Button
              variant="violet"
              className="w-full"
              disabled={generating || extracting}
              onClick={handleGenerate}
            >
              {generating ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Sparkles className="size-4" />
              )}
              {generating
                ? "AI Agent Extracting & Generating..."
                : `Extract & Build ${OUTPUT_MODES.find((m) => m.id === outputMode)?.label}`}
            </Button>
          </CardContent>
        </Card>

        {/* RIGHT PANE: Side-by-Side Review & Answer Editor + One-Click Publish */}
        <Card className="flex flex-col lg:col-span-7">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-4">
            <div>
              <CardTitle className="text-base">
                2. Side-by-Side Q&amp;A Review ({drafts.length})
              </CardTitle>
              <CardDescription>
                Edit questions, verify correct answers, approve items, and assign directly.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {drafts.length > 0 ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setDrafts((prev) =>
                      prev.map((q) => ({ ...q, reviewStatus: "approved" }))
                    )
                  }
                >
                  <CheckCheck className="size-3.5" />
                  Approve All
                </Button>
              ) : null}
              <Button size="sm" variant="outline" onClick={addManualDraft}>
                + Add Item
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPreviewOpen(true)}
                disabled={drafts.length === 0}
              >
                <Eye className="size-3.5" />
                Preview
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={handleExportPdf}
                disabled={drafts.length === 0}
              >
                <Download className="size-3.5" />
                PDF
              </Button>
            </div>
          </CardHeader>

          <CardContent className="flex-1 space-y-4 p-5">
            <div className="max-h-[540px] space-y-3 overflow-y-auto pr-1">
              {drafts.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-16 text-center">
                  <FileText className="mb-3 size-10 text-muted-foreground/40" />
                  <p className="text-sm font-semibold">Side-by-Side Review Queue Empty</p>
                  <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                    Paste text or upload a file on the left, pick Practice / Assignment / Test, and click Generate.
                  </p>
                </div>
              ) : (
                drafts.map((d, idx) => (
                  <div
                    key={d.tempId}
                    className={`space-y-3 rounded-xl border p-4 ${
                      d.reviewStatus === "approved"
                        ? "border-emerald-300 bg-emerald-50/40 dark:border-emerald-500/40 dark:bg-emerald-500/5"
                        : d.reviewStatus === "rejected"
                          ? "border-red-200 bg-red-50/30 opacity-60 dark:border-red-500/30"
                          : "border-border bg-card"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="violet">Q{idx + 1}</Badge>
                        <Select
                          value={d.questionType}
                          onValueChange={(v) =>
                            updateDraft(d.tempId, {
                              questionType: v as DraftQuestion["questionType"],
                            })
                          }
                        >
                          <SelectTrigger className="h-8 w-32 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="mcq">MCQ</SelectItem>
                            <SelectItem value="multi_select">Multi-Select</SelectItem>
                            <SelectItem value="true_false">True/False</SelectItem>
                            <SelectItem value="fill_blank">Fill Blank</SelectItem>
                            <SelectItem value="short_answer">Short Answer</SelectItem>
                            <SelectItem value="long_answer">Long Answer</SelectItem>
                            <SelectItem value="coding">Coding</SelectItem>
                            <SelectItem value="sql">SQL</SelectItem>
                          </SelectContent>
                        </Select>
                        <Select
                          value={d.difficulty}
                          onValueChange={(v) =>
                            updateDraft(d.tempId, {
                              difficulty: v as DraftQuestion["difficulty"],
                            })
                          }
                        >
                          <SelectTrigger className="h-8 w-24 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="easy">Easy</SelectItem>
                            <SelectItem value="medium">Medium</SelectItem>
                            <SelectItem value="hard">Hard</SelectItem>
                          </SelectContent>
                        </Select>
                        <Input
                          type="number"
                          className="h-8 w-16 text-xs"
                          value={d.marks}
                          onChange={(e) =>
                            updateDraft(d.tempId, { marks: Number(e.target.value) || 1 })
                          }
                        />
                      </div>

                      <div className="flex items-center gap-1">
                        <Button
                          size="sm"
                          variant={d.reviewStatus === "approved" ? "default" : "outline"}
                          className="h-8 text-xs"
                          onClick={() => updateDraft(d.tempId, { reviewStatus: "approved" })}
                        >
                          <Check className="size-3.5" />
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant={d.reviewStatus === "rejected" ? "destructive" : "outline"}
                          className="h-8 text-xs"
                          onClick={() => updateDraft(d.tempId, { reviewStatus: "rejected" })}
                        >
                          <X className="size-3.5" />
                          Reject
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-8"
                          onClick={() =>
                            setDrafts((prev) => prev.filter((item) => item.tempId !== d.tempId))
                          }
                        >
                          <Trash2 className="size-3.5 text-red-600" />
                        </Button>
                      </div>
                    </div>

                    <Textarea
                      rows={Math.min(14, Math.max(3, d.questionText.split("\n").length + 1))}
                      value={d.questionText}
                      onChange={(e) => updateDraft(d.tempId, { questionText: e.target.value })}
                      className="font-mono text-xs leading-relaxed"
                    />

                    {d.options.length > 0 ? (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {d.options.map((o, oIdx) => (
                          <div key={o.optionLabel} className="flex items-center gap-2">
                            <Checkbox
                              checked={o.isCorrect}
                              onCheckedChange={(v) =>
                                updateDraft(d.tempId, {
                                  options: d.options.map((opt, i) =>
                                    i === oIdx ? { ...opt, isCorrect: Boolean(v) } : opt
                                  ),
                                })
                              }
                            />
                            <Input
                              className="h-8 text-xs"
                              value={o.optionText}
                              onChange={(e) =>
                                updateDraft(d.tempId, {
                                  options: d.options.map((opt, i) =>
                                    i === oIdx ? { ...opt, optionText: e.target.value } : opt
                                  ),
                                })
                              }
                            />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <Textarea
                        rows={Math.min(10, Math.max(2, d.correctAnswer.split("\n").length))}
                        className="font-mono text-xs"
                        value={d.correctAnswer}
                        onChange={(e) => updateDraft(d.tempId, { correctAnswer: e.target.value })}
                        placeholder="Verified answer / C code solution / rubric..."
                      />
                    )}

                    <Input
                      className="h-8 text-xs"
                      value={d.explanation}
                      onChange={(e) => updateDraft(d.tempId, { explanation: e.target.value })}
                      placeholder="Answer explanation..."
                    />

                    {(d.questionType === "coding" || d.questionType === "sql") && (
                      <div className="grid gap-2 rounded-lg border border-indigo-200/70 bg-indigo-50/40 p-2.5 sm:grid-cols-3 dark:border-indigo-500/20 dark:bg-indigo-950/20">
                        <div className="space-y-1">
                          <Label className="text-[11px] font-semibold">Compiler Language</Label>
                          <Select
                            value={d.codeLanguage || (d.questionType === "sql" ? "sql" : "c")}
                            onValueChange={(v) => updateDraft(d.tempId, { codeLanguage: v })}
                          >
                            <SelectTrigger className="h-8 text-xs bg-background">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="c">C (GCC 13.2)</SelectItem>
                              <SelectItem value="cpp">C++ (G++ 20)</SelectItem>
                              <SelectItem value="python">Python 3</SelectItem>
                              <SelectItem value="javascript">JavaScript (Node)</SelectItem>
                              <SelectItem value="java">Java 22</SelectItem>
                              <SelectItem value="sql">SQL (SQLite)</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] font-semibold">Sample Stdin</Label>
                          <Textarea
                            rows={2}
                            className="font-mono text-[11px] bg-background"
                            value={d.sampleStdin ?? ""}
                            onChange={(e) => updateDraft(d.tempId, { sampleStdin: e.target.value })}
                            placeholder="e.g. 10 20 30 40 50"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] font-semibold">Expected Output</Label>
                          <Textarea
                            rows={2}
                            className="font-mono text-[11px] bg-background"
                            value={d.expectedOutput ?? ""}
                            onChange={(e) =>
                              updateDraft(d.tempId, { expectedOutput: e.target.value })
                            }
                            placeholder="Expected stdout..."
                          />
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Publish & Assign Box (No manual IDs — system auto-generates paper/exam/assignment IDs!) */}
            {drafts.length > 0 ? (
              <div className="space-y-4 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 dark:border-indigo-500/30 dark:bg-indigo-500/10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold">
                    3. Publish Approved ({approvedDrafts.length}) &amp; Assign Students
                  </p>
                  <Badge variant="secondary" className="text-[11px]">
                    Code &amp; ID auto-generated on backend
                  </Badge>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Title *</Label>
                    <Input
                      value={publishTitle}
                      onChange={(e) => setPublishTitle(e.target.value)}
                      placeholder="e.g. C Pointers Quiz / Assignment 1"
                    />
                  </div>
                  {outputMode === "assignment" ? (
                    <div className="space-y-1">
                      <Label className="text-xs">Submission Deadline</Label>
                      <Input
                        type="datetime-local"
                        value={dueAt}
                        onChange={(e) => setDueAt(e.target.value)}
                      />
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <Label className="text-xs">Duration (minutes)</Label>
                      <Input
                        type="number"
                        min={5}
                        max={360}
                        value={durationMinutes}
                        onChange={(e) => setDurationMinutes(Number(e.target.value) || 30)}
                      />
                    </div>
                  )}
                </div>

                {(outputMode === "practice" || outputMode === "test") && students.length > 0 ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Label className="flex items-center gap-1.5 text-xs">
                        <Users className="size-3.5" />
                        Assign to Students ({assignedStudentIds.length} selected — leave empty for all enrolled)
                      </Label>
                      <div className="flex gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant={studentScopeFilter === "course" ? "default" : "outline"}
                          onClick={() => setStudentScopeFilter("course")}
                        >
                          Course Students
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant={studentScopeFilter === "all" ? "default" : "outline"}
                          onClick={() => setStudentScopeFilter("all")}
                        >
                          All ({students.length})
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setAssignedStudentIds([])}
                        >
                          Clear
                        </Button>
                      </div>
                    </div>
                    <div className="grid max-h-32 gap-1.5 overflow-y-auto rounded-lg border border-border bg-background p-2.5 sm:grid-cols-2">
                      {visibleStudents.map((st) => (
                        <label
                          key={st.id}
                          className="flex cursor-pointer items-center justify-between gap-2 rounded px-2 py-1 text-xs hover:bg-secondary/60"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <Checkbox
                              checked={assignedStudentIds.includes(st.id)}
                              onCheckedChange={(v) =>
                                setAssignedStudentIds((prev) =>
                                  v ? [...prev, st.id] : prev.filter((id) => id !== st.id)
                                )
                              }
                            />
                            <span className="truncate">{st.profiles.full_name}</span>
                          </span>
                          <span className="flex shrink-0 gap-1">
                            {st.enrollments.slice(0, 2).map((en) => (
                              <Badge key={en.course_id} variant="secondary" className="text-[10px]">
                                {en.courses?.code}
                              </Badge>
                            ))}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                ) : null}

                <Button
                  variant="violet"
                  className="w-full"
                  disabled={publishing || approvedDrafts.length === 0}
                  onClick={handleApproveAndPublish}
                >
                  {publishing ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Send className="size-4" />
                  )}
                  {publishing
                    ? "Publishing & Generating IDs..."
                    : `Approve & Publish as ${OUTPUT_MODES.find((m) => m.id === outputMode)?.label}`}
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* Paper Preview & PDF Modal */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Paper &amp; Answer Key Preview</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-xs">Institution Name</Label>
              <Input
                value={paperMeta.institutionName}
                onChange={(e) =>
                  setPaperMeta({ ...paperMeta, institutionName: e.target.value })
                }
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Title</Label>
              <Input
                value={publishTitle || paperMeta.title}
                onChange={(e) => setPublishTitle(e.target.value)}
              />
            </div>
          </div>

          <div className="max-h-96 space-y-4 overflow-y-auto rounded-xl border border-border bg-white p-6 text-slate-900">
            <div className="border-b border-slate-200 pb-3 text-center">
              <p className="text-base font-bold uppercase">{paperMeta.institutionName}</p>
              <p className="font-semibold text-blue-900">{publishTitle || paperMeta.title}</p>
              <p className="mt-1 text-xs text-slate-600">
                Duration: {durationMinutes} mins | Max Marks:{" "}
                {(approvedDrafts.length > 0 ? approvedDrafts : drafts).reduce(
                  (s, q) => s + Number(q.marks || 1),
                  0
                )}
              </p>
            </div>
            {(approvedDrafts.length > 0 ? approvedDrafts : drafts).map((q, idx) => (
              <div key={q.tempId} className="space-y-1 text-sm">
                <p className="font-medium">
                  Q{idx + 1}. {q.questionText}{" "}
                  <span className="text-xs text-indigo-700">[{q.marks} Marks]</span>
                </p>
                {q.options.length > 0 ? (
                  <div className="grid grid-cols-2 gap-1 pl-4 text-xs text-slate-700">
                    {q.options.map((o) => (
                      <span key={o.optionLabel} className={o.isCorrect ? "font-semibold text-emerald-700" : ""}>
                        ({o.optionLabel}) {o.optionText} {o.isCorrect ? "✓" : ""}
                      </span>
                    ))}
                  </div>
                ) : q.correctAnswer ? (
                  <p className="pl-4 text-xs text-emerald-700">Answer: {q.correctAnswer}</p>
                ) : null}
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPreviewOpen(false)}>Close</Button>
            <Button variant="violet" onClick={handleExportPdf}>
              <Download className="size-4" />
              Download PDF
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
