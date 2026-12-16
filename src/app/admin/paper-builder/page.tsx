"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AdminSubnav } from "@/components/admin/admin-subnav";
import { Copy, Download, Eye, FileText, Plus, Trash2 } from "lucide-react";
import { exportQuestionPaperPdf } from "@/lib/pdf/paper-export";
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
import { Textarea } from "@/components/ui/textarea";

interface PaperRow {
  id: string;
  title: string;
  institution_name: string;
  paper_code: string | null;
  set_label: string;
  exam_date: string | null;
  duration_minutes: number;
  total_marks: number;
  instructions: string | null;
  courses: { code: string; title: string } | null;
  subjects: { code: string; title: string } | null;
  paper_questions: Array<{
    id: string;
    section_title: string;
    order_index: number;
    marks_override: number | null;
    questions: {
      id: string;
      question_text: string;
      question_type: string;
      marks: number;
      correct_answer: string | null;
      explanation: string | null;
      question_options: Array<{
        option_label: string;
        option_text: string;
        is_correct: boolean;
      }>;
    } | null;
  }>;
}

export default function AdminPaperBuilderPage() {
  const [papers, setPapers] = useState<PaperRow[]>([]);
  const [courses, setCourses] = useState<Array<{ id: string; code: string; title: string }>>([]);
  const [subjects, setSubjects] = useState<
    Array<{ id: string; course_id: string; code: string; title: string }>
  >([]);
  const [questions, setQuestions] = useState<
    Array<{
      id: string;
      course_id: string;
      subject_id: string;
      question_text: string;
      question_type: string;
      difficulty: string;
      marks: number;
    }>
  >([]);

  const [open, setOpen] = useState(false);
  const [previewPaper, setPreviewPaper] = useState<PaperRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [form, setForm] = useState({
    title: "",
    institutionName: "SYLLABRIX Institute",
    courseId: "",
    subjectId: "",
    paperCode: "",
    setLabel: "Set A",
    examDate: "",
    durationMinutes: 90,
    instructions: "All questions are compulsory unless stated otherwise.",
  });

  async function loadAll() {
    const [pRes, cRes, sRes, qRes] = await Promise.all([
      fetch("/api/admin/papers", { cache: "no-store" }),
      fetch("/api/admin/courses", { cache: "no-store" }),
      fetch("/api/admin/subjects", { cache: "no-store" }),
      fetch("/api/admin/questions", { cache: "no-store" }),
    ]);
    if (pRes.ok) setPapers((await pRes.json()).papers ?? []);
    if (cRes.ok) {
      const cl = (await cRes.json()).courses ?? [];
      setCourses(cl);
      if (cl.length > 0 && !form.courseId) setForm((p) => ({ ...p, courseId: cl[0].id }));
    }
    if (sRes.ok) {
      const sl = (await sRes.json()).subjects ?? [];
      setSubjects(sl);
      if (sl.length > 0 && !form.subjectId) setForm((p) => ({ ...p, subjectId: sl[0].id }));
    }
    if (qRes.ok) setQuestions((await qRes.json()).questions ?? []);
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/admin/papers", { cache: "no-store" }),
      fetch("/api/admin/courses", { cache: "no-store" }),
      fetch("/api/admin/subjects", { cache: "no-store" }),
      fetch("/api/admin/questions", { cache: "no-store" }),
    ])
      .then(async ([pRes, cRes, sRes, qRes]) => {
        if (!active) return;
        if (pRes.ok) setPapers((await pRes.json()).papers ?? []);
        if (cRes.ok) {
          const cl = (await cRes.json()).courses ?? [];
          setCourses(cl);
          if (cl.length > 0) setForm((p) => (p.courseId ? p : { ...p, courseId: cl[0].id }));
        }
        if (sRes.ok) {
          const sl = (await sRes.json()).subjects ?? [];
          setSubjects(sl);
          if (sl.length > 0) setForm((p) => (p.subjectId ? p : { ...p, subjectId: sl[0].id }));
        }
        if (qRes.ok) setQuestions((await qRes.json()).questions ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (selectedIds.length === 0) {
      toast.error("Select at least one question from the Question Bank.");
      return;
    }
    setSaving(true);
    try {
      const chosen = questions.filter((q) => selectedIds.includes(q.id));
      const totalMarks = chosen.reduce((s, q) => s + Number(q.marks || 1), 0);

      const res = await fetch("/api/admin/papers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          totalMarks,
          questions: chosen.map((q, idx) => ({
            questionId: q.id,
            sectionTitle:
              q.question_type === "mcq" || q.question_type === "true_false"
                ? "Section A"
                : "Section B",
            orderIndex: idx,
          })),
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast.error(d.error || "Failed to build paper.");
        return;
      }
      toast.success("Question paper built!");
      setOpen(false);
      setSelectedIds([]);
      loadAll();
    } finally {
      setSaving(false);
    }
  }

  async function handleGenerateSet(paper: PaperRow) {
    const nextLabel = paper.set_label === "Set A" ? "Set B" : paper.set_label === "Set B" ? "Set C" : "Set D";
    const res = await fetch("/api/admin/papers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "generate_set",
        sourcePaperId: paper.id,
        setLabel: nextLabel,
      }),
    });
    if (res.ok) {
      toast.success(`Generated shuffled ${nextLabel}!`);
      loadAll();
    }
  }

  function downloadPdf(paper: PaperRow, includeKey: boolean) {
    const sorted = [...(paper.paper_questions ?? [])].sort(
      (a, b) => a.order_index - b.order_index
    );
    exportQuestionPaperPdf({
      institutionName: paper.institution_name,
      title: paper.title,
      courseName: paper.courses ? `${paper.courses.code} — ${paper.courses.title}` : "Course",
      subjectName: paper.subjects ? `${paper.subjects.code} — ${paper.subjects.title}` : "Subject",
      paperCode: paper.paper_code || undefined,
      setLabel: paper.set_label,
      examDate: paper.exam_date || undefined,
      durationMinutes: paper.duration_minutes,
      totalMarks: Number(paper.total_marks),
      instructions: paper.instructions || undefined,
      includeAnswerKey: includeKey,
      questions: sorted
        .filter((pq) => pq.questions)
        .map((pq) => ({
          sectionTitle: pq.section_title,
          questionText: pq.questions!.question_text,
          questionType: pq.questions!.question_type,
          marks: Number(pq.marks_override ?? pq.questions!.marks),
          options: (pq.questions!.question_options ?? []).map((o) => ({
            optionLabel: o.option_label,
            optionText: o.option_text,
            isCorrect: o.is_correct,
          })),
          correctAnswer: pq.questions!.correct_answer,
          explanation: pq.questions!.explanation,
        })),
    });
  }

  const courseSubjects = subjects.filter((s) => s.course_id === form.courseId);
  const availableQuestions = questions.filter(
    (q) => (!form.subjectId || q.subject_id === form.subjectId)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Question Paper Builder</h1>
          <p className="text-sm text-muted-foreground">
            Assemble formatted exam papers, generate shuffled paper sets, preview, and export PDFs.
          </p>
        </div>
        <Button variant="violet" onClick={() => setOpen(true)} disabled={questions.length === 0}>
          <Plus className="size-4" />
          Assemble Paper
        </Button>
      </div>

      <AdminSubnav
        items={[
          { label: "Paper Builder", href: "/admin/paper-builder" },
          { label: "Question Bank", href: "/admin/question-bank" },
          { label: "AI Paper Generator", href: "/admin/ai-generator" },
        ]}
      />

      {papers.length === 0 ? (
        <EmptyState
          icon={<FileText className="size-6" />}
          title="No question papers assembled yet"
          description="Select questions from your Question Bank to build printable PDF papers or link them directly to online examinations."
        />
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {papers.map((p) => (
            <Card key={p.id} className="flex flex-col">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="violet">{p.set_label}</Badge>
                  <span className="text-xs font-mono text-muted-foreground">
                    {p.paper_questions?.length ?? 0} Qs • {p.total_marks} Marks
                  </span>
                </div>
                <CardTitle className="mt-2 line-clamp-1">{p.title}</CardTitle>
                <p className="text-xs text-muted-foreground">
                  {p.courses?.code} • {p.subjects?.title}
                </p>
              </CardHeader>
              <CardContent className="flex-1 text-xs text-muted-foreground space-y-1">
                <p>Institution: {p.institution_name}</p>
                <p>Duration: {p.duration_minutes} mins</p>
              </CardContent>
              <CardFooter className="flex flex-wrap justify-between gap-2 border-t border-border pt-4">
                <div className="flex gap-1">
                  <Button size="sm" variant="outline" onClick={() => setPreviewPaper(p)}>
                    <Eye className="size-3.5" />
                    Preview
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => handleGenerateSet(p)}>
                    <Copy className="size-3.5" />
                    New Set
                  </Button>
                </div>
                <div className="flex gap-1">
                  <Button size="sm" variant="violet" onClick={() => downloadPdf(p, true)}>
                    <Download className="size-3.5" />
                    PDF
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={async () => {
                      await fetch(`/api/admin/papers?id=${p.id}`, { method: "DELETE" });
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

      {/* Assemble Paper Dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader><DialogTitle>Assemble Question Paper</DialogTitle></DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Paper Title *</Label>
                <Input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="End Semester Examination 2026"
                />
              </div>
              <div className="space-y-1">
                <Label>Institution Name</Label>
                <Input
                  value={form.institutionName}
                  onChange={(e) => setForm({ ...form, institutionName: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Course *</Label>
                <Select
                  value={form.courseId}
                  onValueChange={(v) => {
                    const s = subjects.find((x) => x.course_id === v);
                    setForm({ ...form, courseId: v, subjectId: s?.id || "" });
                    setSelectedIds([]);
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
              <div className="space-y-1">
                <Label>Subject *</Label>
                <Select
                  value={form.subjectId}
                  onValueChange={(v) => {
                    setForm({ ...form, subjectId: v });
                    setSelectedIds([]);
                  }}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {courseSubjects.map((s) => (
                      <SelectItem key={s.id} value={s.id}>{s.code} — {s.title}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Set Label</Label>
                <Input
                  value={form.setLabel}
                  onChange={(e) => setForm({ ...form, setLabel: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Duration (minutes)</Label>
                <Input
                  type="number"
                  min={5}
                  value={form.durationMinutes}
                  onChange={(e) =>
                    setForm({ ...form, durationMinutes: Number(e.target.value) })
                  }
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label>Instructions</Label>
              <Textarea
                rows={2}
                value={form.instructions}
                onChange={(e) => setForm({ ...form, instructions: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label>Select Questions ({selectedIds.length} selected)</Label>
              <div className="max-h-56 overflow-y-auto rounded-xl border border-border p-3 space-y-2">
                {availableQuestions.map((qn) => {
                  const checked = selectedIds.includes(qn.id);
                  return (
                    <label
                      key={qn.id}
                      className="flex items-start gap-2.5 rounded-lg p-2 hover:bg-secondary/60 cursor-pointer text-xs"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(v) =>
                          setSelectedIds((prev) =>
                            v ? [...prev, qn.id] : prev.filter((id) => id !== qn.id)
                          )
                        }
                      />
                      <span className="flex-1">
                        <strong className="uppercase text-indigo-600 mr-1.5">
                          [{qn.question_type}]
                        </strong>
                        {qn.question_text}
                      </span>
                      <span className="font-mono shrink-0">{qn.marks}m</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" variant="violet" disabled={saving}>
                {saving ? "Saving..." : "Save Paper"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Preview Dialog */}
      <Dialog open={Boolean(previewPaper)} onOpenChange={(o) => !o && setPreviewPaper(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{previewPaper?.title} — Preview</DialogTitle>
          </DialogHeader>
          {previewPaper ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-border bg-white p-6 text-slate-900 space-y-4 max-h-96 overflow-y-auto">
                <div className="text-center border-b border-slate-200 pb-3">
                  <p className="font-bold uppercase">{previewPaper.institution_name}</p>
                  <p className="font-semibold text-blue-900">
                    {previewPaper.title} ({previewPaper.set_label})
                  </p>
                  <p className="text-xs text-slate-600">
                    {previewPaper.courses?.title} • {previewPaper.subjects?.title} •{" "}
                    {previewPaper.duration_minutes} mins • {previewPaper.total_marks} Marks
                  </p>
                </div>
                {[...previewPaper.paper_questions]
                  .sort((a, b) => a.order_index - b.order_index)
                  .map((pq, idx) => (
                    <div key={pq.id} className="text-sm space-y-1">
                      <p className="font-medium">
                        Q{idx + 1}. {pq.questions?.question_text}{" "}
                        <span className="text-xs text-indigo-700">
                          [{pq.marks_override ?? pq.questions?.marks} Marks]
                        </span>
                      </p>
                    </div>
                  ))}
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => downloadPdf(previewPaper, false)}>
                  Download Student Copy (PDF)
                </Button>
                <Button variant="violet" onClick={() => downloadPdf(previewPaper, true)}>
                  Download + Answer Key (PDF)
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
