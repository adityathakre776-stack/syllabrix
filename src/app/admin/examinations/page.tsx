"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ClipboardCheck,
  Copy,
  Eye,
  Plus,
  Send,
  Trash2,
  Users,
} from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

interface ExamRow {
  id: string;
  title: string;
  description: string | null;
  course_id: string;
  subject_id: string | null;
  paper_id: string | null;
  batch: string | null;
  starts_at: string;
  ends_at: string;
  duration_minutes: number;
  total_marks: number;
  passing_marks: number;
  negative_marking_enabled: boolean;
  randomize_questions: boolean;
  randomize_options: boolean;
  max_attempts: number;
  result_visibility: string;
  results_published: boolean;
  instructions: string | null;
  status: string;
  courses: { code: string; title: string } | null;
  subjects: { title: string } | null;
  examination_questions: Array<{ id: string }>;
  examination_assignments: Array<{
    id: string;
    student_id: string | null;
    batch: string | null;
  }>;
  examination_attempts: Array<{ id: string; status: string }>;
}

interface ExamStudentRow {
  id: string;
  student_id_code: string;
  batch: string | null;
  profiles: { full_name: string };
  enrollments: Array<{
    course_id: string;
    courses: { id: string; code: string; title: string } | null;
  }>;
}

export default function AdminExaminationsPage() {
  const [exams, setExams] = useState<ExamRow[]>([]);
  const [courses, setCourses] = useState<Array<{ id: string; code: string; title: string }>>([]);
  const [subjects, setSubjects] = useState<
    Array<{ id: string; course_id: string; code: string; title: string }>
  >([]);
  const [papers, setPapers] = useState<Array<{ id: string; title: string; total_marks: number }>>([]);
  const [questions, setQuestions] = useState<
    Array<{ id: string; course_id: string; subject_id: string; question_text: string; marks: number }>
  >([]);
  const [students, setStudents] = useState<ExamStudentRow[]>([]);

  const [open, setOpen] = useState(false);
  const [previewExam, setPreviewExam] = useState<ExamRow | null>(null);
  const [assignModalExam, setAssignModalExam] = useState<ExamRow | null>(null);
  const [assignStudentIds, setAssignStudentIds] = useState<string[]>([]);
  const [studentSearch, setStudentSearch] = useState("");
  const [studentCourseView, setStudentCourseView] = useState<"exam_course" | "all">("exam_course");
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState(() => {
    const nowLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000)
      .toISOString()
      .slice(0, 16);
    const nextWeekLocal = new Date(
      Date.now() + 7 * 86_400_000 - new Date().getTimezoneOffset() * 60_000
    )
      .toISOString()
      .slice(0, 16);
    return {
      title: "",
      description: "",
      courseId: "",
      subjectId: "",
      paperId: "",
      semester: "",
      batch: "",
      startsAt: nowLocal,
      endsAt: nextWeekLocal,
      durationMinutes: 60,
      totalMarks: 50,
      passingMarks: 20,
      negativeMarkingEnabled: false,
      randomizeQuestions: true,
      randomizeOptions: true,
      maxAttempts: 1,
      resultVisibility: "instant" as "instant" | "after_end" | "manual_approval",
      instructions:
        "Read every question carefully. Responses auto-save periodically and auto-submit when time expires.",
      status: "active" as "draft" | "scheduled" | "active",
      questionIds: [] as string[],
      assignedStudentIds: [] as string[],
    };
  });

  async function loadAll() {
    const [eRes, cRes, sRes, pRes, qRes, stRes] = await Promise.all([
      fetch("/api/admin/examinations", { cache: "no-store" }),
      fetch("/api/admin/courses", { cache: "no-store" }),
      fetch("/api/admin/subjects", { cache: "no-store" }),
      fetch("/api/admin/papers", { cache: "no-store" }),
      fetch("/api/admin/questions", { cache: "no-store" }),
      fetch("/api/admin/students", { cache: "no-store" }),
    ]);

    if (eRes.ok) setExams((await eRes.json()).examinations ?? []);
    if (cRes.ok) {
      const cl = (await cRes.json()).courses ?? [];
      setCourses(cl);
      if (cl.length > 0 && !form.courseId) setForm((p) => ({ ...p, courseId: cl[0].id }));
    }
    if (sRes.ok) setSubjects((await sRes.json()).subjects ?? []);
    if (pRes.ok) setPapers((await pRes.json()).papers ?? []);
    if (qRes.ok) setQuestions((await qRes.json()).questions ?? []);
    if (stRes.ok) setStudents((await stRes.json()).students ?? []);
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/admin/examinations", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/admin/courses", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/admin/subjects", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/admin/papers", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/admin/questions", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/admin/students", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
    ]).then(([eData, cData, sData, pData, qData, stData]) => {
      if (!active) return;
      if (eData) setExams(eData.examinations ?? []);
      if (cData) {
        const cl = cData.courses ?? [];
        setCourses(cl);
        if (cl.length > 0) setForm((p) => (p.courseId ? p : { ...p, courseId: cl[0].id }));
      }
      if (sData) setSubjects(sData.subjects ?? []);
      if (pData) setPapers(pData.papers ?? []);
      if (qData) setQuestions(qData.questions ?? []);
      if (stData) setStudents(stData.students ?? []);
    });
    return () => {
      active = false;
    };
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const selectedQs = questions.filter((q) => form.questionIds.includes(q.id));
      const computedMarks =
        selectedQs.length > 0
          ? selectedQs.reduce((s, q) => s + Number(q.marks), 0)
          : form.totalMarks;

      const res = await fetch("/api/admin/examinations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          subjectId: form.subjectId || null,
          paperId: form.paperId || null,
          totalMarks: computedMarks,
          assignedBatches: form.batch ? [form.batch] : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to create examination.");
        return;
      }
      toast.success("Examination created & scheduled!");
      setOpen(false);
      loadAll();
    } finally {
      setSaving(false);
    }
  }

  async function handleDuplicate(id: string) {
    const res = await fetch("/api/admin/examinations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "duplicate", id }),
    });
    if (res.ok) {
      toast.success("Examination duplicated as draft.");
      loadAll();
    }
  }

  async function handlePublishResults(id: string) {
    const res = await fetch("/api/admin/examinations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action: "publish_results" }),
    });
    if (res.ok) {
      toast.success("Examination results published & students notified.");
      loadAll();
    }
  }

  async function handleActivate(id: string, nextStatus: string) {
    const res = await fetch("/api/admin/examinations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: nextStatus }),
    });
    if (res.ok) {
      toast.success(`Status updated to ${nextStatus}.`);
      loadAll();
    }
  }

  const courseSubjects = subjects.filter((s) => s.course_id === form.courseId);
  const courseQuestions = questions.filter((q) => q.course_id === form.courseId);

  const studentLookup = useMemo(
    () => new Map(students.map((st) => [st.id, st])),
    [students]
  );

  function filterPickerStudents(courseId: string) {
    const term = studentSearch.trim().toLowerCase();
    return students.filter((st) => {
      if (
        studentCourseView === "exam_course" &&
        courseId &&
        !st.enrollments?.some((e) => e.course_id === courseId)
      ) {
        return false;
      }
      if (!term) return true;
      return (
        st.profiles.full_name.toLowerCase().includes(term) ||
        st.student_id_code.toLowerCase().includes(term) ||
        (st.enrollments ?? []).some((e) =>
          (e.courses?.code || "").toLowerCase().includes(term)
        )
      );
    });
  }

  function openAssignStudents(ex: ExamRow) {
    setAssignModalExam(ex);
    setAssignStudentIds(
      (ex.examination_assignments ?? [])
        .map((a) => a.student_id)
        .filter((id): id is string => Boolean(id))
    );
    setStudentSearch("");
    setStudentCourseView("exam_course");
  }

  async function handleSaveAssignments() {
    if (!assignModalExam) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/examinations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: assignModalExam.id,
          action: "update_assignments",
          assignedStudentIds: assignStudentIds,
          assignedBatches: assignModalExam.batch ? [assignModalExam.batch] : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to update student assignments.");
        return;
      }
      toast.success(
        assignStudentIds.length > 0
          ? `Assigned test individually to ${assignStudentIds.length} student(s).`
          : "Updated to course-wide assignment."
      );
      setAssignModalExam(null);
      loadAll();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Examination Management</h1>
          <p className="text-sm text-muted-foreground">
            Schedule secure timed exams, assign batches or students, randomize order, and release results.
          </p>
        </div>
        <Button variant="violet" onClick={() => setOpen(true)} disabled={courses.length === 0}>
          <Plus className="size-4" />
          Create Examination
        </Button>
      </div>

      {exams.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="size-6" />}
          title="No examinations scheduled yet"
          description="Create an examination from your Question Bank or an assembled Question Paper."
          action={
            <Button variant="violet" onClick={() => setOpen(true)} disabled={courses.length === 0}>
              <Plus className="size-4" />
              Create Examination
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {exams.map((ex) => (
            <Card key={ex.id} className="flex flex-col">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="violet">{ex.courses?.code}</Badge>
                  <Badge
                    variant={
                      ex.status === "active"
                        ? "success"
                        : ex.status === "draft"
                          ? "secondary"
                          : "warning"
                    }
                  >
                    {ex.status.toUpperCase()}
                  </Badge>
                </div>
                <CardTitle className="mt-2 line-clamp-1">{ex.title}</CardTitle>
                <p className="text-xs text-muted-foreground">
                  {ex.examination_questions?.length ?? 0} Questions • {ex.total_marks} Marks •{" "}
                  {ex.duration_minutes} mins
                </p>
              </CardHeader>
              <CardContent className="flex-1 space-y-2 text-xs text-muted-foreground">
                <p>Opens: {formatDateTime(ex.starts_at)}</p>
                <p>Closes: {formatDateTime(ex.ends_at)}</p>
                <p>
                  Attempts: {ex.examination_attempts?.length ?? 0} • Max {ex.max_attempts} per student
                </p>
                <p>
                  Results:{" "}
                  {ex.results_published ? "Published" : ex.result_visibility.replace("_", " ")}
                </p>
                <p className="font-medium text-foreground">
                  {(() => {
                    const indIds = (ex.examination_assignments ?? [])
                      .map((a) => a.student_id)
                      .filter((id): id is string => Boolean(id));
                    if (indIds.length > 0) {
                      const names = indIds
                        .slice(0, 2)
                        .map((id) => studentLookup.get(id)?.profiles.full_name || "Student")
                        .join(", ");
                      return `Individual: ${indIds.length} student(s) (${names}${indIds.length > 2 ? ", …" : ""})`;
                    }
                    return ex.batch
                      ? `Batch: ${ex.batch}`
                      : `All Enrolled in ${ex.courses?.code || "Course"}`;
                  })()}
                </p>
              </CardContent>
              <CardFooter className="flex flex-wrap justify-between gap-2 border-t border-border pt-4">
                <div className="flex gap-1">
                  <Button size="sm" variant="outline" onClick={() => openAssignStudents(ex)}>
                    <Users className="size-3.5" />
                    Assign
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setPreviewExam(ex)}>
                    <Eye className="size-3.5" />
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => handleDuplicate(ex.id)}>
                    <Copy className="size-3.5" />
                  </Button>
                </div>
                <div className="flex gap-1">
                  {ex.status === "draft" ? (
                    <Button size="sm" variant="violet" onClick={() => handleActivate(ex.id, "active")}>
                      Publish
                    </Button>
                  ) : null}
                  {!ex.results_published ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handlePublishResults(ex.id)}
                      title="Publish Results"
                    >
                      <Send className="size-3.5" />
                      Release
                    </Button>
                  ) : null}
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={async () => {
                      await fetch(`/api/admin/examinations?id=${ex.id}`, { method: "DELETE" });
                      loadAll();
                    }}
                  >
                    <Trash2 className="size-4 text-red-600" />
                  </Button>
                </div>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      {/* Create Examination Dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader><DialogTitle>Create &amp; Schedule Examination</DialogTitle></DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1 sm:col-span-2">
                <Label>Examination Name *</Label>
                <Input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Mid-Term Assessment — Operating Systems"
                />
              </div>
              <div className="space-y-1">
                <Label>Course *</Label>
                <Select
                  value={form.courseId}
                  onValueChange={(v) =>
                    setForm({ ...form, courseId: v, subjectId: "", questionIds: [] })
                  }
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {courses.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.code} — {c.title}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Subject (Optional)</Label>
                <Select
                  value={form.subjectId || "all"}
                  onValueChange={(v) => setForm({ ...form, subjectId: v === "all" ? "" : v })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Subjects</SelectItem>
                    {courseSubjects.map((s) => (
                      <SelectItem key={s.id} value={s.id}>{s.title}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Question Paper Template (Optional)</Label>
                <Select
                  value={form.paperId || "none"}
                  onValueChange={(v) => setForm({ ...form, paperId: v === "none" ? "" : v })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Select manually from Bank below</SelectItem>
                    {papers.map((p) => (
                      <SelectItem key={p.id} value={p.id}>{p.title} ({p.total_marks}m)</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Target Batch (Blank = All Enrolled)</Label>
                <Input
                  value={form.batch}
                  onChange={(e) => setForm({ ...form, batch: e.target.value })}
                  placeholder="2026-A"
                />
              </div>
              <div className="space-y-1">
                <Label>Starts At *</Label>
                <Input
                  type="datetime-local"
                  required
                  value={form.startsAt}
                  onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Ends At *</Label>
                <Input
                  type="datetime-local"
                  required
                  value={form.endsAt}
                  onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Duration (minutes)</Label>
                <Input
                  type="number"
                  min={1}
                  value={form.durationMinutes}
                  onChange={(e) =>
                    setForm({ ...form, durationMinutes: Number(e.target.value) })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Passing Marks</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.passingMarks}
                  onChange={(e) =>
                    setForm({ ...form, passingMarks: Number(e.target.value) })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Max Attempts</Label>
                <Input
                  type="number"
                  min={1}
                  value={form.maxAttempts}
                  onChange={(e) => setForm({ ...form, maxAttempts: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-1">
                <Label>Result Visibility</Label>
                <Select
                  value={form.resultVisibility}
                  onValueChange={(v) =>
                    setForm({
                      ...form,
                      resultVisibility: v as "instant" | "after_end" | "manual_approval",
                    })
                  }
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="instant">Instant Result</SelectItem>
                    <SelectItem value="after_end">After Exam Window Ends</SelectItem>
                    <SelectItem value="manual_approval">Manual Admin Approval</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Initial Status</Label>
                <Select
                  value={form.status}
                  onValueChange={(v) =>
                    setForm({ ...form, status: v as "draft" | "scheduled" | "active" })
                  }
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active (Live in Window)</SelectItem>
                    <SelectItem value="scheduled">Scheduled</SelectItem>
                    <SelectItem value="draft">Draft</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3 pt-1">
              <label className="flex items-center justify-between rounded-lg border border-border p-3 text-xs">
                <span>Negative Marking</span>
                <Switch
                  checked={form.negativeMarkingEnabled}
                  onCheckedChange={(v) =>
                    setForm({ ...form, negativeMarkingEnabled: v })
                  }
                />
              </label>
              <label className="flex items-center justify-between rounded-lg border border-border p-3 text-xs">
                <span>Randomize Questions</span>
                <Switch
                  checked={form.randomizeQuestions}
                  onCheckedChange={(v) => setForm({ ...form, randomizeQuestions: v })}
                />
              </label>
              <label className="flex items-center justify-between rounded-lg border border-border p-3 text-xs">
                <span>Randomize Options</span>
                <Switch
                  checked={form.randomizeOptions}
                  onCheckedChange={(v) => setForm({ ...form, randomizeOptions: v })}
                />
              </label>
            </div>

            {!form.paperId ? (
              <div className="space-y-2">
                <Label>Select Questions ({form.questionIds.length} selected)</Label>
                <div className="max-h-44 overflow-y-auto rounded-xl border border-border p-3 space-y-2">
                  {courseQuestions.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No published questions in this course yet.
                    </p>
                  ) : (
                    courseQuestions.map((qn) => (
                      <label key={qn.id} className="flex items-start gap-2 text-xs cursor-pointer">
                        <Checkbox
                          checked={form.questionIds.includes(qn.id)}
                          onCheckedChange={(v) =>
                            setForm((prev) => ({
                              ...prev,
                              questionIds: v
                                ? [...prev.questionIds, qn.id]
                                : prev.questionIds.filter((id) => id !== qn.id),
                            }))
                          }
                        />
                        <span className="flex-1">{qn.question_text}</span>
                        <span className="font-mono shrink-0">{qn.marks}m</span>
                      </label>
                    ))
                  )}
                </div>
              </div>
            ) : null}

            {students.length > 0 ? (
              <div className="space-y-2 rounded-xl border border-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label className="text-xs font-semibold">
                    Assign Individual Students ({form.assignedStudentIds.length} selected — leave empty for all enrolled)
                  </Label>
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant={studentCourseView === "exam_course" ? "default" : "outline"}
                      onClick={() => setStudentCourseView("exam_course")}
                    >
                      In Course
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={studentCourseView === "all" ? "default" : "outline"}
                      onClick={() => setStudentCourseView("all")}
                    >
                      All ({students.length})
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          assignedStudentIds: filterPickerStudents(form.courseId).map((s) => s.id),
                        }))
                      }
                    >
                      Select Shown
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setForm((prev) => ({ ...prev, assignedStudentIds: [] }))}
                    >
                      Clear
                    </Button>
                  </div>
                </div>
                <Input
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Filter students by name, ID, or course..."
                  className="h-8 text-xs"
                />
                <div className="grid max-h-40 gap-2 overflow-y-auto pt-1 sm:grid-cols-2">
                  {filterPickerStudents(form.courseId).map((st) => (
                    <label
                      key={st.id}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-border/70 px-2.5 py-1.5 text-xs hover:bg-secondary/50"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Checkbox
                          checked={form.assignedStudentIds.includes(st.id)}
                          onCheckedChange={(v) =>
                            setForm((prev) => ({
                              ...prev,
                              assignedStudentIds: v
                                ? [...prev.assignedStudentIds, st.id]
                                : prev.assignedStudentIds.filter((id) => id !== st.id),
                            }))
                          }
                        />
                        <span className="truncate font-medium">
                          {st.profiles.full_name} ({st.student_id_code})
                        </span>
                      </span>
                      <span className="flex shrink-0 gap-1">
                        {(st.enrollments ?? []).slice(0, 2).map((en) => (
                          <Badge key={en.course_id} variant="secondary" className="text-[10px]">
                            {en.courses?.code || "C"}
                          </Badge>
                        ))}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="space-y-1">
              <Label>Instructions</Label>
              <Textarea
                rows={2}
                value={form.instructions}
                onChange={(e) => setForm({ ...form, instructions: e.target.value })}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" variant="violet" disabled={saving}>
                {saving ? "Publishing..." : "Save Examination"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Assign Individual Students Modal */}
      <Dialog
        open={Boolean(assignModalExam)}
        onOpenChange={(o) => !o && setAssignModalExam(null)}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              Assign Students — {assignModalExam?.title}
            </DialogTitle>
          </DialogHeader>
          {assignModalExam ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={studentCourseView === "exam_course" ? "default" : "outline"}
                    onClick={() => setStudentCourseView("exam_course")}
                  >
                    {assignModalExam.courses?.code || "Course"} Students
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={studentCourseView === "all" ? "default" : "outline"}
                    onClick={() => setStudentCourseView("all")}
                  >
                    All Registered ({students.length})
                  </Button>
                </div>
                <div className="flex gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setAssignStudentIds(
                        filterPickerStudents(assignModalExam.course_id).map((s) => s.id)
                      )
                    }
                  >
                    Select Shown
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setAssignStudentIds([])}
                  >
                    Clear (All Enrolled)
                  </Button>
                </div>
              </div>

              <Input
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Search by student name, ID, or course code..."
              />

              <p className="text-xs text-muted-foreground">
                {assignStudentIds.length > 0
                  ? `${assignStudentIds.length} individual student(s) selected — ONLY these students will see this examination.`
                  : `No individual students selected — assigned to all enrolled ${assignModalExam.courses?.code || ""} students.`}
              </p>

              <div className="grid max-h-64 gap-2 overflow-y-auto rounded-xl border border-border p-3 sm:grid-cols-2">
                {filterPickerStudents(assignModalExam.course_id).map((st) => (
                  <label
                    key={st.id}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-border/70 px-3 py-2 text-xs hover:bg-secondary/50"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Checkbox
                        checked={assignStudentIds.includes(st.id)}
                        onCheckedChange={(v) =>
                          setAssignStudentIds((prev) =>
                            v ? [...prev, st.id] : prev.filter((id) => id !== st.id)
                          )
                        }
                      />
                      <span className="truncate font-medium">
                        {st.profiles.full_name} ({st.student_id_code})
                      </span>
                    </span>
                    <span className="flex shrink-0 gap-1">
                      {(st.enrollments ?? []).length === 0 ? (
                        <Badge variant="warning" className="text-[10px]">Unassigned</Badge>
                      ) : (
                        st.enrollments.map((en) => (
                          <Badge key={en.course_id} variant="violet" className="text-[10px]">
                            {en.courses?.code || "Course"}
                          </Badge>
                        ))
                      )}
                    </span>
                  </label>
                ))}
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setAssignModalExam(null)}>
                  Cancel
                </Button>
                <Button variant="violet" disabled={saving} onClick={handleSaveAssignments}>
                  {saving ? "Saving..." : "Save Student Assignments"}
                </Button>
              </DialogFooter>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Exam Preview Modal */}
      <Dialog open={Boolean(previewExam)} onOpenChange={(o) => !o && setPreviewExam(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{previewExam?.title}</DialogTitle></DialogHeader>
          {previewExam ? (
            <div className="space-y-3 text-sm">
              <p><strong>Course:</strong> {previewExam.courses?.code} — {previewExam.courses?.title}</p>
              <p><strong>Window:</strong> {formatDateTime(previewExam.starts_at)} to {formatDateTime(previewExam.ends_at)}</p>
              <p><strong>Duration:</strong> {previewExam.duration_minutes} minutes</p>
              <p><strong>Total / Passing Marks:</strong> {previewExam.total_marks} / {previewExam.passing_marks}</p>
              <p><strong>Negative Marking:</strong> {previewExam.negative_marking_enabled ? "Enabled" : "Disabled"}</p>
              <p><strong>Randomization:</strong> Questions ({previewExam.randomize_questions ? "Yes" : "No"}) • Options ({previewExam.randomize_options ? "Yes" : "No"})</p>
              <p><strong>Instructions:</strong> {previewExam.instructions || "Standard rules apply."}</p>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
