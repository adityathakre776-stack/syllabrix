"use client";

import { useEffect, useState } from "react";
import Papa from "papaparse";
import { toast } from "sonner";
import { AdminSubnav } from "@/components/admin/admin-subnav";
import {
  Copy,
  Download,
  Edit,
  ListChecks,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { formatDate } from "@/lib/utils";
import {
  normalizeCompilerLanguage,
  parseCodingTestCases,
  resolveCourseCompilerLanguage,
} from "@/lib/compiler/languages";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

const QUESTION_TYPES = [
  { value: "mcq", label: "Single Choice MCQ" },
  { value: "multi_select", label: "Multiple Select MCQ" },
  { value: "true_false", label: "True / False" },
  { value: "fill_blank", label: "Fill in the Blanks" },
  { value: "short_answer", label: "Short Answer" },
  { value: "long_answer", label: "Long Answer" },
  { value: "coding", label: "Coding Question" },
  { value: "sql", label: "SQL Question" },
  { value: "image_based", label: "Image-Based Question" },
] as const;

type QType = (typeof QUESTION_TYPES)[number]["value"];

interface QuestionRow {
  id: string;
  course_id: string;
  subject_id: string;
  chapter_id: string | null;
  question_type: QType;
  difficulty: "easy" | "medium" | "hard";
  question_text: string;
  image_url: string | null;
  code_snippet: string | null;
  code_language: string | null;
  marks: number;
  negative_marks: number;
  correct_answer: string | null;
  accepted_answers?: unknown;
  explanation: string | null;
  reference_material: string | null;
  source: string;
  status: "draft" | "published" | "archived";
  created_at: string;
  courses: { id: string; code: string; title: string } | null;
  subjects: { id: string; code: string; title: string } | null;
  chapters: { id: string; title: string } | null;
  question_options: Array<{
    id: string;
    option_label: string;
    option_text: string;
    is_correct: boolean;
    order_index: number;
  }>;
}

interface OptionDraft {
  optionLabel: string;
  optionText: string;
  isCorrect: boolean;
}

const DEFAULT_OPTIONS: OptionDraft[] = [
  { optionLabel: "A", optionText: "", isCorrect: true },
  { optionLabel: "B", optionText: "", isCorrect: false },
  { optionLabel: "C", optionText: "", isCorrect: false },
  { optionLabel: "D", optionText: "", isCorrect: false },
];

export default function AdminQuestionBankPage() {
  const [questions, setQuestions] = useState<QuestionRow[]>([]);
  const [courses, setCourses] = useState<Array<{ id: string; code: string; title: string }>>([]);
  const [subjects, setSubjects] = useState<
    Array<{ id: string; course_id: string; code: string; title: string }>
  >([]);
  const [chapters, setChapters] = useState<
    Array<{ id: string; subject_id: string; title: string }>
  >([]);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState("");
  const [courseFilter, setCourseFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [diffFilter, setDiffFilter] = useState("all");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    courseId: "",
    subjectId: "",
    chapterId: "",
    questionType: "mcq" as QType,
    difficulty: "medium" as "easy" | "medium" | "hard",
    questionText: "",
    imageUrl: "",
    codeSnippet: "",
    codeLanguage: "c",
    sampleStdin: "",
    expectedOutput: "",
    marks: 1,
    negativeMarks: 0,
    correctAnswer: "",
    explanation: "",
    referenceMaterial: "",
    status: "published" as "draft" | "published" | "archived",
  });
  const [options, setOptions] = useState<OptionDraft[]>(DEFAULT_OPTIONS);

  async function loadAll() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (courseFilter !== "all") params.set("courseId", courseFilter);
      if (typeFilter !== "all") params.set("questionType", typeFilter);
      if (diffFilter !== "all") params.set("difficulty", diffFilter);
      if (q.trim()) params.set("q", q.trim());

      const [qRes, cRes, sRes, chRes] = await Promise.all([
        fetch(`/api/admin/questions?${params.toString()}`, { cache: "no-store" }),
        fetch("/api/admin/courses", { cache: "no-store" }),
        fetch("/api/admin/subjects", { cache: "no-store" }),
        fetch("/api/admin/chapters", { cache: "no-store" }),
      ]);

      if (qRes.ok) setQuestions((await qRes.json()).questions ?? []);
      if (cRes.ok) {
        const cl = (await cRes.json()).courses ?? [];
        setCourses(cl);
        if (cl.length > 0 && !form.courseId) {
          setForm((p) => ({ ...p, courseId: cl[0].id }));
        }
      }
      if (sRes.ok) {
        const sl = (await sRes.json()).subjects ?? [];
        setSubjects(sl);
        if (sl.length > 0 && !form.subjectId) {
          setForm((p) => ({ ...p, subjectId: sl[0].id }));
        }
      }
      if (chRes.ok) setChapters((await chRes.json()).chapters ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (courseFilter !== "all") params.set("courseId", courseFilter);
    if (typeFilter !== "all") params.set("questionType", typeFilter);
    if (diffFilter !== "all") params.set("difficulty", diffFilter);
    if (q.trim()) params.set("q", q.trim());

    Promise.all([
      fetch(`/api/admin/questions?${params.toString()}`, { cache: "no-store" }),
      fetch("/api/admin/courses", { cache: "no-store" }),
      fetch("/api/admin/subjects", { cache: "no-store" }),
      fetch("/api/admin/chapters", { cache: "no-store" }),
    ])
      .then(async ([qRes, cRes, sRes, chRes]) => {
        if (!active) return;
        if (qRes.ok) setQuestions((await qRes.json()).questions ?? []);
        if (cRes.ok) {
          const cl = (await cRes.json()).courses ?? [];
          setCourses(cl);
          if (cl.length > 0) {
            setForm((p) => (p.courseId ? p : { ...p, courseId: cl[0].id }));
          }
        }
        if (sRes.ok) {
          const sl = (await sRes.json()).subjects ?? [];
          setSubjects(sl);
          if (sl.length > 0) {
            setForm((p) => (p.subjectId ? p : { ...p, subjectId: sl[0].id }));
          }
        }
        if (chRes.ok) setChapters((await chRes.json()).chapters ?? []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseFilter, typeFilter, diffFilter]);

  function openCreate() {
    setEditingId(null);
    const defaultCourse = courses[0]?.id || "";
    const defaultSub = subjects.find((s) => s.course_id === defaultCourse)?.id || subjects[0]?.id || "";
    const inferredCourseLang =
      resolveCourseCompilerLanguage(courses.find((c) => c.id === defaultCourse)) || "c";
    setForm({
      courseId: defaultCourse,
      subjectId: defaultSub,
      chapterId: "",
      questionType: "mcq",
      difficulty: "medium",
      questionText: "",
      imageUrl: "",
      codeSnippet: "",
      codeLanguage: inferredCourseLang,
      sampleStdin: "",
      expectedOutput: "",
      marks: 1,
      negativeMarks: 0,
      correctAnswer: "",
      explanation: "",
      referenceMaterial: "",
      status: "published",
    });
    setOptions(DEFAULT_OPTIONS.map((o) => ({ ...o })));
    setDialogOpen(true);
  }

  function openEdit(row: QuestionRow) {
    setEditingId(row.id);
    const parsedCases = parseCodingTestCases(row.accepted_answers);
    const courseLang = resolveCourseCompilerLanguage(row.courses);
    setForm({
      courseId: row.course_id,
      subjectId: row.subject_id,
      chapterId: row.chapter_id || "",
      questionType: row.question_type,
      difficulty: row.difficulty,
      questionText: row.question_text,
      imageUrl: row.image_url || "",
      codeSnippet: row.code_snippet || "",
      codeLanguage: normalizeCompilerLanguage(row.code_language) || courseLang || "c",
      sampleStdin: parsedCases[0]?.stdin || "",
      expectedOutput: parsedCases[0]?.expectedOutput || "",
      marks: Number(row.marks),
      negativeMarks: Number(row.negative_marks),
      correctAnswer: row.correct_answer || "",
      explanation: row.explanation || "",
      referenceMaterial: row.reference_material || "",
      status: row.status,
    });
    setOptions(
      row.question_options?.length
        ? row.question_options
            .sort((a, b) => a.order_index - b.order_index)
            .map((o) => ({
              optionLabel: o.option_label,
              optionText: o.option_text,
              isCorrect: o.is_correct,
            }))
        : DEFAULT_OPTIONS.map((o) => ({ ...o }))
    );
    setDialogOpen(true);
  }

  const usesOptions =
    form.questionType === "mcq" ||
    form.questionType === "multi_select" ||
    form.questionType === "true_false" ||
    form.questionType === "image_based";

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const preparedOptions = usesOptions
        ? form.questionType === "true_false"
          ? [
              {
                optionLabel: "A",
                optionText: "True",
                isCorrect: options[0]?.isCorrect ?? true,
              },
              {
                optionLabel: "B",
                optionText: "False",
                isCorrect: !(options[0]?.isCorrect ?? true),
              },
            ]
          : options.filter((o) => o.optionText.trim().length > 0)
        : [];

      const isCodeOrSql = form.questionType === "coding" || form.questionType === "sql";
      const acceptedAnswersPayload =
        isCodeOrSql && (form.sampleStdin.trim() || form.expectedOutput.trim())
          ? [
              {
                name: "Sample 1",
                stdin: form.sampleStdin,
                expectedOutput: form.expectedOutput,
              },
            ]
          : undefined;

      const res = await fetch("/api/admin/questions", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editingId ? { id: editingId } : {}),
          ...form,
          codeLanguage: form.questionType === "sql" ? "sql" : form.codeLanguage,
          ...(acceptedAnswersPayload ? { acceptedAnswers: acceptedAnswersPayload } : {}),
          chapterId: form.chapterId || null,
          marks: Number(form.marks),
          negativeMarks: Number(form.negativeMarks),
          options: preparedOptions,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast.error(d.error || "Failed to save question.");
        return;
      }
      toast.success(editingId ? "Question updated." : "Question added to bank.");
      setDialogOpen(false);
      loadAll();
    } finally {
      setSaving(false);
    }
  }

  async function handleDuplicate(id: string) {
    const res = await fetch("/api/admin/questions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "duplicate", id }),
    });
    if (res.ok) {
      toast.success("Question duplicated.");
      loadAll();
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Archive this question?")) return;
    const res = await fetch(`/api/admin/questions?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Question archived.");
      loadAll();
    }
  }

  function handleExportCsv() {
    const csv = Papa.unparse(
      questions.map((qn) => ({
        course: qn.courses?.code || "",
        subject: qn.subjects?.code || "",
        question_type: qn.question_type,
        difficulty: qn.difficulty,
        marks: qn.marks,
        negative_marks: qn.negative_marks,
        question_text: qn.question_text,
        correct_answer:
          qn.question_options?.filter((o) => o.is_correct).map((o) => o.option_text).join("; ") ||
          qn.correct_answer ||
          "",
        explanation: qn.explanation || "",
        source: qn.source,
      }))
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `syllabrix-question-bank-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleImportCsv(file: File) {
    if (courses.length === 0 || subjects.length === 0) {
      toast.error("Create at least one course and subject before importing questions.");
      return;
    }
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (res) => {
        const defaultCourseId = courses[0].id;
        const defaultSubjectId = subjects[0].id;
        const rows = res.data
          .filter((r) => r.question_text?.trim())
          .map((r) => ({
            courseId: courses.find((c) => c.code === r.course)?.id || defaultCourseId,
            subjectId: subjects.find((s) => s.code === r.subject)?.id || defaultSubjectId,
            questionType: (r.question_type as QType) || "mcq",
            difficulty: (r.difficulty as "easy" | "medium" | "hard") || "medium",
            questionText: r.question_text.trim(),
            marks: Number(r.marks) || 1,
            negativeMarks: Number(r.negative_marks) || 0,
            correctAnswer: r.correct_answer || "",
            explanation: r.explanation || "",
            options: [r.option_a, r.option_b, r.option_c, r.option_d]
              .map((opt, idx) =>
                opt?.trim()
                  ? {
                      optionLabel: String.fromCharCode(65 + idx),
                      optionText: opt.trim(),
                      isCorrect:
                        (r.correct_option || "A").toUpperCase() ===
                        String.fromCharCode(65 + idx),
                    }
                  : null
              )
              .filter(Boolean),
          }));

        const apiRes = await fetch("/api/admin/questions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "bulk_import", rows }),
        });
        const data = await apiRes.json();
        if (apiRes.ok) {
          toast.success(`Imported ${data.imported} questions.`);
          loadAll();
        } else {
          toast.error(data.error || "Import failed.");
        }
      },
    });
  }

  const courseSubjects = subjects.filter((s) => s.course_id === form.courseId);
  const subjectChapters = chapters.filter((ch) => ch.subject_id === form.subjectId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Question Bank</h1>
          <p className="text-sm text-muted-foreground">
            Manage MCQs, multi-select, coding, SQL, descriptive, and image-based items.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Button variant="outline" onClick={handleExportCsv} disabled={questions.length === 0}>
            <Download className="size-4" />
            Export CSV
          </Button>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium hover:bg-secondary">
            <Upload className="size-4" />
            Import CSV
            <input
              type="file"
              accept=".csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleImportCsv(f);
              }}
            />
          </label>
          <Button variant="violet" onClick={openCreate} disabled={subjects.length === 0}>
            <Plus className="size-4" />
            Add Question
          </Button>
        </div>
      </div>

      <AdminSubnav
        items={[
          { label: "Paper Builder", href: "/admin/paper-builder" },
          { label: "Question Bank", href: "/admin/question-bank" },
          { label: "AI Paper Generator", href: "/admin/ai-generator" },
        ]}
      />

      {/* Filters */}
      <Card>
        <CardContent className="p-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2 flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && loadAll()}
                placeholder="Search question text..."
                className="pl-9"
              />
            </div>
            <Button variant="outline" onClick={loadAll}>Search</Button>
          </div>

          <Select value={courseFilter} onValueChange={setCourseFilter}>
            <SelectTrigger><SelectValue placeholder="Course" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Courses</SelectItem>
              {courses.map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.code}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger><SelectValue placeholder="Type" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              {QUESTION_TYPES.map((t) => (
                <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={diffFilter} onValueChange={setDiffFilter}>
            <SelectTrigger><SelectValue placeholder="Difficulty" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Difficulties</SelectItem>
              <SelectItem value="easy">Easy</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="hard">Hard</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Questions List */}
      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : questions.length === 0 ? (
        <EmptyState
          icon={<ListChecks className="size-6" />}
          title="No questions in bank yet"
          description="Add questions manually, import CSV, or run the AI Question Paper Generator."
          action={
            <Button variant="violet" onClick={openCreate} disabled={subjects.length === 0}>
              <Plus className="size-4" />
              Create Question
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {questions.map((qn) => (
            <Card key={qn.id}>
              <CardHeader className="pb-2 flex flex-row items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="violet">{qn.question_type.replace("_", " ").toUpperCase()}</Badge>
                    <Badge
                      variant={
                        qn.difficulty === "easy"
                          ? "success"
                          : qn.difficulty === "hard"
                            ? "destructive"
                            : "warning"
                      }
                    >
                      {qn.difficulty}
                    </Badge>
                    <Badge variant="outline">
                      {qn.courses?.code} • {qn.subjects?.code}
                    </Badge>
                    <span className="text-xs font-mono text-muted-foreground">
                      +{qn.marks} / -{qn.negative_marks} marks
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Added {formatDate(qn.created_at)}
                    </span>
                  </div>
                  <CardTitle className="text-base font-medium leading-relaxed">
                    {qn.question_text}
                  </CardTitle>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button variant="ghost" size="icon" onClick={() => openEdit(qn)} title="Edit">
                    <Edit className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleDuplicate(qn.id)}
                    title="Duplicate"
                  >
                    <Copy className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleDelete(qn.id)}
                    title="Archive"
                  >
                    <Trash2 className="size-4 text-red-600" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {qn.question_options?.length > 0 ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {qn.question_options
                      .sort((a, b) => a.order_index - b.order_index)
                      .map((opt) => (
                        <div
                          key={opt.id}
                          className={`rounded-lg border px-3 py-2 ${
                            opt.is_correct
                              ? "border-emerald-300 bg-emerald-50/70 font-semibold text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-200"
                              : "border-border text-muted-foreground"
                          }`}
                        >
                          ({opt.option_label}) {opt.option_text}
                        </div>
                      ))}
                  </div>
                ) : qn.correct_answer ? (
                  <p className="rounded-lg bg-secondary/60 px-3 py-2 text-foreground">
                    <strong>Answer Key:</strong> {qn.correct_answer}
                  </p>
                ) : null}
                {qn.explanation ? (
                  <p className="text-muted-foreground">
                    <strong>Explanation:</strong> {qn.explanation}
                  </p>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Question Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Question" : "Create Question"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Course *</Label>
                <Select
                  value={form.courseId}
                  onValueChange={(v) => {
                    const firstSub = subjects.find((s) => s.course_id === v)?.id || "";
                    const crsLang = resolveCourseCompilerLanguage(courses.find((c) => c.id === v));
                    setForm({
                      ...form,
                      courseId: v,
                      subjectId: firstSub,
                      chapterId: "",
                      ...(crsLang ? { codeLanguage: crsLang } : {}),
                    });
                  }}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {courses.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.code} — {c.title}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Subject *</Label>
                <Select
                  value={form.subjectId}
                  onValueChange={(v) => setForm({ ...form, subjectId: v, chapterId: "" })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {courseSubjects.map((s) => (
                      <SelectItem key={s.id} value={s.id}>{s.code} — {s.title}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Chapter (Optional)</Label>
                <Select
                  value={form.chapterId || "none"}
                  onValueChange={(v) => setForm({ ...form, chapterId: v === "none" ? "" : v })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No specific chapter</SelectItem>
                    {subjectChapters.map((ch) => (
                      <SelectItem key={ch.id} value={ch.id}>{ch.title}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Question Type *</Label>
                <Select
                  value={form.questionType}
                  onValueChange={(v) => setForm({ ...form, questionType: v as QType })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {QUESTION_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Difficulty</Label>
                <Select
                  value={form.difficulty}
                  onValueChange={(v) =>
                    setForm({ ...form, difficulty: v as "easy" | "medium" | "hard" })
                  }
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="easy">Easy</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="hard">Hard</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label>Marks</Label>
                  <Input
                    type="number"
                    step="0.5"
                    min="0.5"
                    value={form.marks}
                    onChange={(e) => setForm({ ...form, marks: Number(e.target.value) })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Neg.</Label>
                  <Input
                    type="number"
                    step="0.25"
                    min="0"
                    value={form.negativeMarks}
                    onChange={(e) =>
                      setForm({ ...form, negativeMarks: Number(e.target.value) })
                    }
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Question Prompt *</Label>
              <Textarea
                required
                rows={3}
                value={form.questionText}
                onChange={(e) => setForm({ ...form, questionText: e.target.value })}
              />
            </div>

            {(form.questionType === "coding" || form.questionType === "sql") && (
              <div className="space-y-3 rounded-xl border border-indigo-200/70 bg-indigo-50/40 p-3 dark:border-indigo-500/20 dark:bg-indigo-950/20">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label>Compiler Language</Label>
                    <Select
                      value={form.questionType === "sql" ? "sql" : form.codeLanguage}
                      onValueChange={(v) => setForm({ ...form, codeLanguage: v })}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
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
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label>Starter Code / Schema Snippet</Label>
                    <Textarea
                      rows={3}
                      className="font-mono text-xs"
                      value={form.codeSnippet}
                      onChange={(e) => setForm({ ...form, codeSnippet: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Sample Input (stdin)</Label>
                    <Textarea
                      rows={2}
                      className="font-mono text-xs"
                      value={form.sampleStdin}
                      onChange={(e) => setForm({ ...form, sampleStdin: e.target.value })}
                      placeholder="Sample stdin for student compiler..."
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Expected Output (stdout)</Label>
                    <Textarea
                      rows={2}
                      className="font-mono text-xs"
                      value={form.expectedOutput}
                      onChange={(e) => setForm({ ...form, expectedOutput: e.target.value })}
                      placeholder="Expected output for Check Tests..."
                    />
                  </div>
                </div>
              </div>
            )}

            {form.questionType === "image_based" && (
              <div className="space-y-1.5">
                <Label>Question Image URL</Label>
                <Input
                  value={form.imageUrl}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                  placeholder="https://..."
                />
              </div>
            )}

            {usesOptions && form.questionType !== "true_false" && (
              <div className="space-y-2">
                <Label>Answer Options (check correct option(s))</Label>
                <div className="space-y-2">
                  {options.map((opt, idx) => (
                    <div key={opt.optionLabel} className="flex items-center gap-2">
                      <Checkbox
                        checked={opt.isCorrect}
                        onCheckedChange={(v) => {
                          setOptions((prev) =>
                            prev.map((item, i) => {
                              if (form.questionType === "mcq" || form.questionType === "image_based") {
                                return { ...item, isCorrect: i === idx };
                              }
                              return i === idx ? { ...item, isCorrect: Boolean(v) } : item;
                            })
                          );
                        }}
                      />
                      <span className="w-6 text-xs font-bold">{opt.optionLabel}.</span>
                      <Input
                        value={opt.optionText}
                        onChange={(e) =>
                          setOptions((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, optionText: e.target.value } : item
                            )
                          )
                        }
                        placeholder={`Option ${opt.optionLabel}`}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {form.questionType === "true_false" && (
              <div className="space-y-1.5">
                <Label>Correct Answer</Label>
                <Select
                  value={options[0]?.isCorrect ? "true" : "false"}
                  onValueChange={(v) =>
                    setOptions([
                      { optionLabel: "A", optionText: "True", isCorrect: v === "true" },
                      { optionLabel: "B", optionText: "False", isCorrect: v === "false" },
                    ])
                  }
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="true">True</SelectItem>
                    <SelectItem value="false">False</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            {!usesOptions && (
              <div className="space-y-1.5">
                <Label>Correct Answer / Expected Solution / Rubric</Label>
                <Textarea
                  rows={2}
                  value={form.correctAnswer}
                  onChange={(e) => setForm({ ...form, correctAnswer: e.target.value })}
                />
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Explanation</Label>
                <Textarea
                  rows={2}
                  value={form.explanation}
                  onChange={(e) => setForm({ ...form, explanation: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Reference Material</Label>
                <Textarea
                  rows={2}
                  value={form.referenceMaterial}
                  onChange={(e) =>
                    setForm({ ...form, referenceMaterial: e.target.value })
                  }
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" variant="violet" disabled={saving}>
                {saving ? "Saving..." : editingId ? "Update Question" : "Add Question"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
