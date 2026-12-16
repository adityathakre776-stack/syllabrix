"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { AdminSubnav } from "@/components/admin/admin-subnav";
import { Layers, Plus, Trash2 } from "lucide-react";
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

interface SubjectRow {
  id: string;
  course_id: string;
  code: string;
  title: string;
  description: string | null;
  order_index: number;
  is_published: boolean;
  courses: { id: string; code: string; title: string } | null;
  chapters: Array<{ id: string }>;
}

interface CourseOpt {
  id: string;
  code: string;
  title: string;
}

export default function AdminSubjectsPage() {
  const [subjects, setSubjects] = useState<SubjectRow[]>([]);
  const [courses, setCourses] = useState<CourseOpt[]>([]);
  const [courseFilter, setCourseFilter] = useState("all");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    courseId: "",
    code: "",
    title: "",
    description: "",
    orderIndex: 1,
  });

  async function load() {
    const [sRes, cRes] = await Promise.all([
      fetch("/api/admin/subjects", { cache: "no-store" }),
      fetch("/api/admin/courses", { cache: "no-store" }),
    ]);
    if (sRes.ok) {
      const sd = await sRes.json();
      setSubjects(sd.subjects ?? []);
    }
    if (cRes.ok) {
      const cd = await cRes.json();
      const list = cd.courses ?? [];
      setCourses(list);
      if (list.length > 0 && !form.courseId) {
        setForm((prev) => ({ ...prev, courseId: list[0].id }));
      }
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/admin/subjects", { cache: "no-store" }),
      fetch("/api/admin/courses", { cache: "no-store" }),
    ])
      .then(async ([sRes, cRes]) => {
        if (!active) return;
        if (sRes.ok) {
          const sd = await sRes.json();
          setSubjects(sd.subjects ?? []);
        }
        if (cRes.ok) {
          const cd = await cRes.json();
          const list = cd.courses ?? [];
          setCourses(list);
          if (list.length > 0) {
            setForm((prev) => (prev.courseId ? prev : { ...prev, courseId: list[0].id }));
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/subjects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const d = await res.json();
      if (!res.ok) {
        toast.error(d.error || "Unable to create subject.");
        return;
      }
      toast.success("Subject added.");
      setOpen(false);
      setForm((prev) => ({ ...prev, code: "", title: "", description: "" }));
      load();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Archive this subject?")) return;
    const res = await fetch(`/api/admin/subjects?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Subject archived.");
      load();
    }
  }

  const visible = subjects.filter(
    (s) => courseFilter === "all" || s.course_id === courseFilter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Subjects</h1>
          <p className="text-sm text-muted-foreground">
            Organize subjects under courses and structure their chapter sequence.
          </p>
        </div>
        <div className="flex gap-2.5">
          <Select value={courseFilter} onValueChange={setCourseFilter}>
            <SelectTrigger className="w-52">
              <SelectValue placeholder="Filter by Course" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Courses</SelectItem>
              {courses.map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.code} — {c.title}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="violet" onClick={() => setOpen(true)} disabled={courses.length === 0}>
            <Plus className="size-4" />
            Add Subject
          </Button>
        </div>
      </div>

      <AdminSubnav
        items={[
          { label: "Courses", href: "/admin/courses" },
          { label: "Subjects", href: "/admin/subjects" },
          { label: "Chapters & Materials", href: "/admin/chapters" },
        ]}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Subjects ({visible.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {visible.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Layers className="size-6" />}
                title="No subjects found"
                description={
                  courses.length === 0
                    ? "Create a course first before adding subjects."
                    : "Add subjects to this course to build chapters and question banks."
                }
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Subject</TableHead>
                  <TableHead>Course</TableHead>
                  <TableHead>Chapters</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-mono text-xs font-semibold">{s.code}</TableCell>
                    <TableCell>
                      <p className="font-semibold text-foreground">{s.title}</p>
                      {s.description ? (
                        <p className="text-xs text-muted-foreground line-clamp-1">{s.description}</p>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <Badge variant="violet">{s.courses?.code || "Course"}</Badge>
                    </TableCell>
                    <TableCell className="text-sm">{s.chapters?.length ?? 0}</TableCell>
                    <TableCell className="text-right space-x-2">
                      <Button variant="ghost" size="sm" asChild>
                        <Link href={`/admin/chapters?subjectId=${s.id}`}>Chapters</Link>
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => handleDelete(s.id)}>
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
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Subject</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Course *</Label>
              <Select
                value={form.courseId}
                onValueChange={(v) => setForm({ ...form, courseId: v })}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {courses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.code} — {c.title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Subject Code *</Label>
                <Input
                  required
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  placeholder="SQL-101"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Order</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.orderIndex}
                  onChange={(e) => setForm({ ...form, orderIndex: Number(e.target.value) })}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Subject Title *</Label>
              <Input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Relational Algebra & SQL"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" variant="violet" disabled={saving}>
                {saving ? "Saving..." : "Create Subject"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
