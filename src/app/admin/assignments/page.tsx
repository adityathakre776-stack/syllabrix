"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AdminSubnav } from "@/components/admin/admin-subnav";
import { BookMarked, Plus, Trash2 } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

interface AssignmentRow {
  id: string;
  title: string;
  batch: string | null;
  due_at: string;
  max_marks: number;
  allow_resubmission: boolean;
  reference_file_name: string | null;
  status: string;
  courses: { id: string; code: string; title: string } | null;
  subjects: { title: string } | null;
  assignment_submissions: Array<{ id: string; status: string }>;
}

export default function AdminAssignmentsPage() {
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [courses, setCourses] = useState<Array<{ id: string; code: string; title: string }>>([]);
  const [subjects, setSubjects] = useState<Array<{ id: string; course_id: string; title: string }>>([]);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState(() => {
    const defaultDue = new Date(
      Date.now() + 5 * 86_400_000 - new Date().getTimezoneOffset() * 60_000
    )
      .toISOString()
      .slice(0, 16);
    return {
      title: "",
      description: "",
      instructions: "",
      courseId: "",
      subjectId: "",
      batch: "",
      dueAt: defaultDue,
      maxMarks: 100,
      allowResubmission: true,
      allowLateSubmission: false,
    };
  });
  const [refFile, setRefFile] = useState<File | null>(null);

  async function loadAll() {
    const [aRes, cRes, sRes] = await Promise.all([
      fetch("/api/admin/assignments", { cache: "no-store" }),
      fetch("/api/admin/courses", { cache: "no-store" }),
      fetch("/api/admin/subjects", { cache: "no-store" }),
    ]);
    if (aRes.ok) setAssignments((await aRes.json()).assignments ?? []);
    if (cRes.ok) {
      const cl = (await cRes.json()).courses ?? [];
      setCourses(cl);
      if (cl.length > 0 && !form.courseId) setForm((p) => ({ ...p, courseId: cl[0].id }));
    }
    if (sRes.ok) setSubjects((await sRes.json()).subjects ?? []);
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/admin/assignments", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/admin/courses", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/admin/subjects", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
    ]).then(([aData, cData, sData]) => {
      if (!active) return;
      if (aData) setAssignments(aData.assignments ?? []);
      if (cData) {
        const cl = cData.courses ?? [];
        setCourses(cl);
        if (cl.length > 0) setForm((p) => (p.courseId ? p : { ...p, courseId: cl[0].id }));
      }
      if (sData) setSubjects(sData.subjects ?? []);
    });
    return () => {
      active = false;
    };
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("title", form.title);
      fd.append("description", form.description);
      fd.append("instructions", form.instructions);
      fd.append("courseId", form.courseId);
      if (form.subjectId) fd.append("subjectId", form.subjectId);
      if (form.batch) fd.append("batch", form.batch);
      fd.append("dueAt", form.dueAt);
      fd.append("maxMarks", String(form.maxMarks));
      fd.append("allowResubmission", String(form.allowResubmission));
      fd.append("allowLateSubmission", String(form.allowLateSubmission));
      if (refFile) fd.append("file", refFile);

      const res = await fetch("/api/admin/assignments", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to publish assignment.");
        return;
      }
      toast.success("Assignment published & students notified.");
      setOpen(false);
      setRefFile(null);
      setForm((p) => ({ ...p, title: "", description: "", instructions: "" }));
      loadAll();
    } finally {
      setSaving(false);
    }
  }

  const courseSubjects = subjects.filter((s) => s.course_id === form.courseId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Assignment Management</h1>
          <p className="text-sm text-muted-foreground">
            Publish coursework with reference documents, deadlines, and resubmission rules.
          </p>
        </div>
        <Button variant="violet" onClick={() => setOpen(true)} disabled={courses.length === 0}>
          <Plus className="size-4" />
          New Assignment
        </Button>
      </div>

      <AdminSubnav
        items={[
          { label: "Assignments", href: "/admin/assignments" },
          { label: "Student Submissions", href: "/admin/submissions" },
        ]}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Published Assignments ({assignments.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {assignments.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<BookMarked className="size-6" />}
                title="No assignments published yet"
                description="Create an assignment to collect PDF, DOCX, or image submissions from students."
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Course</TableHead>
                  <TableHead>Deadline</TableHead>
                  <TableHead>Submissions</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assignments.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell>
                      <p className="font-semibold">{a.title}</p>
                      {a.reference_file_name ? (
                        <p className="text-xs text-muted-foreground">Ref: {a.reference_file_name}</p>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <Badge variant="violet">{a.courses?.code}</Badge>
                      {a.batch ? <Badge variant="outline" className="ml-1.5">{a.batch}</Badge> : null}
                    </TableCell>
                    <TableCell className="text-xs">{formatDateTime(a.due_at)}</TableCell>
                    <TableCell className="text-xs font-mono">
                      {a.assignment_submissions?.length ?? 0} received • {a.max_marks}m
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={async () => {
                          await fetch(`/api/admin/assignments?id=${a.id}`, { method: "DELETE" });
                          loadAll();
                        }}
                      >
                        <Trash2 className="size-4 text-red-600" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>Create Assignment</DialogTitle></DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Title *</Label>
              <Input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Normalization & ER Diagram Lab"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Course *</Label>
                <Select
                  value={form.courseId}
                  onValueChange={(v) => setForm({ ...form, courseId: v, subjectId: "" })}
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
                <Label>Subject (Optional)</Label>
                <Select
                  value={form.subjectId || "none"}
                  onValueChange={(v) => setForm({ ...form, subjectId: v === "none" ? "" : v })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">General Course Assignment</SelectItem>
                    {courseSubjects.map((s) => (
                      <SelectItem key={s.id} value={s.id}>{s.title}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Deadline *</Label>
                <Input
                  type="datetime-local"
                  required
                  value={form.dueAt}
                  onChange={(e) => setForm({ ...form, dueAt: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Max Marks</Label>
                <Input
                  type="number"
                  min={1}
                  value={form.maxMarks}
                  onChange={(e) => setForm({ ...form, maxMarks: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Target Batch (Blank = All Enrolled Students)</Label>
                <Input
                  value={form.batch}
                  onChange={(e) => setForm({ ...form, batch: e.target.value })}
                  placeholder="2026-A"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Instructions</Label>
              <Textarea
                rows={3}
                value={form.instructions}
                onChange={(e) => setForm({ ...form, instructions: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Reference Attachment (PDF, DOCX, Image)</Label>
              <Input
                type="file"
                onChange={(e) => setRefFile(e.target.files?.[0] ?? null)}
              />
            </div>
            <div className="flex flex-wrap gap-4 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <Checkbox
                  checked={form.allowResubmission}
                  onCheckedChange={(v) => setForm({ ...form, allowResubmission: Boolean(v) })}
                />
                <span>Allow Resubmission Before Deadline</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <Checkbox
                  checked={form.allowLateSubmission}
                  onCheckedChange={(v) => setForm({ ...form, allowLateSubmission: Boolean(v) })}
                />
                <span>Allow Late Submission</span>
              </label>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" variant="violet" disabled={saving}>
                {saving ? "Publishing..." : "Publish Assignment"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
