"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { AdminSubnav } from "@/components/admin/admin-subnav";
import {
  BookOpen,
  Edit,
  Eye,
  EyeOff,
  Megaphone,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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

interface CourseItem {
  id: string;
  code: string;
  title: string;
  description: string | null;
  thumbnail_url: string | null;
  instructor_name: string | null;
  instructor_email: string | null;
  branch: string | null;
  semester: string | null;
  target_batches: string[];
  visibility: "public" | "enrolled" | "batch" | "private";
  is_published: boolean;
  subjects: Array<{ id: string }>;
  enrollments: Array<{ id: string }>;
}

const EMPTY_FORM = {
  code: "",
  title: "",
  description: "",
  thumbnailUrl: "",
  instructorName: "",
  instructorEmail: "",
  branch: "",
  semester: "",
  targetBatchesText: "",
  visibility: "enrolled" as "public" | "enrolled" | "batch" | "private",
  isPublished: true,
};

export default function AdminCoursesPage() {
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingThumb, setUploadingThumb] = useState(false);

  const [batchModalCourse, setBatchModalCourse] = useState<CourseItem | null>(null);
  const [batchName, setBatchName] = useState("");
  const [announceCourse, setAnnounceCourse] = useState<CourseItem | null>(null);
  const [announceForm, setAnnounceForm] = useState({ title: "", message: "", batch: "" });

  async function loadCourses() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/courses", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setCourses(d.courses ?? []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/admin/courses", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (active && d) setCourses(d.courses ?? []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  }

  function openEdit(c: CourseItem) {
    setEditingId(c.id);
    setForm({
      code: c.code,
      title: c.title,
      description: c.description || "",
      thumbnailUrl: c.thumbnail_url || "",
      instructorName: c.instructor_name || "",
      instructorEmail: c.instructor_email || "",
      branch: c.branch || "",
      semester: c.semester || "",
      targetBatchesText: (c.target_batches ?? []).join(", "),
      visibility: c.visibility,
      isPublished: c.is_published,
    });
    setDialogOpen(true);
  }

  async function handleThumbnailUpload(file: File) {
    setUploadingThumb(true);
    try {
      const fd = new FormData();
      fd.append("bucket", "course-thumbnails");
      fd.append("file", file);
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Thumbnail upload failed.");
        return;
      }
      setForm((prev) => ({ ...prev, thumbnailUrl: data.publicUrl }));
      toast.success("Thumbnail uploaded.");
    } finally {
      setUploadingThumb(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const targetBatches = form.targetBatchesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const payload = {
        ...(editingId ? { id: editingId } : {}),
        code: form.code,
        title: form.title,
        description: form.description,
        thumbnailUrl: form.thumbnailUrl,
        instructorName: form.instructorName,
        instructorEmail: form.instructorEmail,
        branch: form.branch,
        semester: form.semester,
        targetBatches,
        visibility: form.visibility,
        isPublished: form.isPublished,
      };

      const res = await fetch("/api/admin/courses", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to save course.");
        return;
      }

      toast.success(editingId ? "Course updated." : "Course created.");
      setDialogOpen(false);
      loadCourses();
    } finally {
      setSaving(false);
    }
  }

  async function togglePublish(c: CourseItem) {
    const res = await fetch("/api/admin/courses", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: c.id,
        action: "toggle_publish",
        isPublished: !c.is_published,
      }),
    });
    if (!res.ok) {
      toast.error("Unable to toggle publish status.");
      return;
    }
    toast.success(c.is_published ? "Course unpublished." : "Course published.");
    loadCourses();
  }

  async function archiveCourse(c: CourseItem) {
    if (!confirm(`Archive course ${c.code} — ${c.title}?`)) return;
    const res = await fetch(`/api/admin/courses?id=${c.id}`, { method: "DELETE" });
    if (!res.ok) {
      toast.error("Failed to archive course.");
      return;
    }
    toast.success("Course archived.");
    loadCourses();
  }

  async function handleEnrollBatch(e: React.FormEvent) {
    e.preventDefault();
    if (!batchModalCourse || !batchName.trim()) return;
    const res = await fetch("/api/admin/courses", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: batchModalCourse.id,
        action: "enroll_batch",
        batch: batchName.trim(),
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error || "Failed to enroll batch.");
      return;
    }
    toast.success(`Enrolled ${d.enrolledCount} active students from batch ${batchName}.`);
    setBatchModalCourse(null);
    setBatchName("");
    loadCourses();
  }

  async function handleAnnounce(e: React.FormEvent) {
    e.preventDefault();
    if (!announceCourse) return;
    const res = await fetch("/api/admin/courses", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: announceCourse.id,
        action: "announce",
        title: announceForm.title,
        message: announceForm.message,
        batch: announceForm.batch || null,
      }),
    });
    if (!res.ok) {
      toast.error("Failed to post announcement.");
      return;
    }
    toast.success("Course announcement posted & students notified.");
    setAnnounceCourse(null);
    setAnnounceForm({ title: "", message: "", batch: "" });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Course Management</h1>
          <p className="text-sm text-muted-foreground">
            Create courses, assign instructors, manage visibility, enroll batches, and post updates.
          </p>
        </div>
        <Button variant="violet" onClick={openCreate}>
          <Plus className="size-4" />
          New Course
        </Button>
      </div>

      <AdminSubnav
        items={[
          { label: "Courses", href: "/admin/courses" },
          { label: "Subjects", href: "/admin/subjects" },
          { label: "Chapters & Materials", href: "/admin/chapters" },
        ]}
      />

      {loading ? (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : courses.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="size-6" />}
          title="No courses created yet"
          description="Create your first course to start organizing subjects, chapters, question banks, and exams."
          action={
            <Button variant="violet" onClick={openCreate}>
              <Plus className="size-4" />
              Create First Course
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {courses.map((c) => (
            <Card key={c.id} className="flex flex-col overflow-hidden">
              {c.thumbnail_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={c.thumbnail_url}
                  alt={c.title}
                  className="h-40 w-full object-cover"
                />
              ) : (
                <div className="flex h-40 items-center justify-center bg-gradient-to-br from-blue-950 via-indigo-900 to-violet-800 text-white">
                  <BookOpen className="size-10 opacity-80" />
                </div>
              )}

              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="violet">{c.code}</Badge>
                  <div className="flex items-center gap-1.5">
                    <Badge variant="outline">{c.visibility}</Badge>
                    <Badge variant={c.is_published ? "success" : "secondary"}>
                      {c.is_published ? "Published" : "Draft"}
                    </Badge>
                  </div>
                </div>
                <CardTitle className="mt-2 line-clamp-1">{c.title}</CardTitle>
              </CardHeader>

              <CardContent className="flex-1 space-y-2 text-sm text-muted-foreground">
                <p className="line-clamp-2">
                  {c.description || "No description provided."}
                </p>
                <div className="flex flex-wrap gap-3 pt-1 text-xs">
                  <span>{c.subjects?.length ?? 0} Subjects</span>
                  <span className="flex items-center gap-1">
                    <Users className="size-3.5" />
                    {c.enrollments?.length ?? 0} Enrolled
                  </span>
                  {c.instructor_name ? <span>Instructor: {c.instructor_name}</span> : null}
                </div>
              </CardContent>

              <CardFooter className="flex flex-wrap justify-between gap-2 border-t border-border pt-4">
                <div className="flex gap-1">
                  <Button variant="ghost" size="sm" asChild>
                    <Link href={`/admin/subjects?courseId=${c.id}`}>Subjects</Link>
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Enroll Batch"
                    onClick={() => setBatchModalCourse(c)}
                  >
                    <UserPlus className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Post Announcement"
                    onClick={() => setAnnounceCourse(c)}
                  >
                    <Megaphone className="size-4" />
                  </Button>
                </div>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    title={c.is_published ? "Unpublish" : "Publish"}
                    onClick={() => togglePublish(c)}
                  >
                    {c.is_published ? (
                      <EyeOff className="size-4 text-amber-600" />
                    ) : (
                      <Eye className="size-4 text-emerald-600" />
                    )}
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => openEdit(c)}>
                    <Edit className="size-4" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => archiveCourse(c)}>
                    <Trash2 className="size-4 text-red-600" />
                  </Button>
                </div>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Course Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Course" : "Create Course"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Course Code *</Label>
                <Input
                  required
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  placeholder="CS-301"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Course Title *</Label>
                <Input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Database Management Systems"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Description</Label>
                <Textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Instructor Name</Label>
                <Input
                  value={form.instructorName}
                  onChange={(e) => setForm({ ...form, instructorName: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Instructor Email</Label>
                <Input
                  type="email"
                  value={form.instructorEmail}
                  onChange={(e) => setForm({ ...form, instructorEmail: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Branch</Label>
                <Input
                  value={form.branch}
                  onChange={(e) => setForm({ ...form, branch: e.target.value })}
                  placeholder="Computer Science"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Semester</Label>
                <Input
                  value={form.semester}
                  onChange={(e) => setForm({ ...form, semester: e.target.value })}
                  placeholder="Sem 5"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Visibility</Label>
                <Select
                  value={form.visibility}
                  onValueChange={(v) =>
                    setForm({ ...form, visibility: v as typeof form.visibility })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="public">Public (Visible on Catalog)</SelectItem>
                    <SelectItem value="enrolled">Enrolled Students Only</SelectItem>
                    <SelectItem value="batch">Target Batches</SelectItem>
                    <SelectItem value="private">Private (Hidden)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Target Batches (comma-separated)</Label>
                <Input
                  value={form.targetBatchesText}
                  onChange={(e) =>
                    setForm({ ...form, targetBatchesText: e.target.value })
                  }
                  placeholder="2026-A, 2026-B"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Course Thumbnail (Upload or URL)</Label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    value={form.thumbnailUrl}
                    onChange={(e) => setForm({ ...form, thumbnailUrl: e.target.value })}
                    placeholder="https://..."
                  />
                  <Input
                    type="file"
                    accept="image/*"
                    disabled={uploadingThumb}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleThumbnailUpload(f);
                    }}
                    className="sm:w-56"
                  />
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="violet" disabled={saving}>
                {saving ? "Saving..." : editingId ? "Update Course" : "Create Course"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Enroll Batch Dialog */}
      <Dialog
        open={Boolean(batchModalCourse)}
        onOpenChange={(o) => !o && setBatchModalCourse(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Enroll Batch into {batchModalCourse?.code}</DialogTitle>
            <DialogDescription>
              Automatically enrolls all active students belonging to the specified batch.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEnrollBatch} className="space-y-4">
            <div className="space-y-2">
              <Label>Batch Name</Label>
              <Input
                required
                value={batchName}
                onChange={(e) => setBatchName(e.target.value)}
                placeholder="2026-A"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setBatchModalCourse(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="violet">Enroll Batch</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Announcement Dialog */}
      <Dialog
        open={Boolean(announceCourse)}
        onOpenChange={(o) => !o && setAnnounceCourse(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Course Announcement — {announceCourse?.code}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAnnounce} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input
                required
                value={announceForm.title}
                onChange={(e) => setAnnounceForm({ ...announceForm, title: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Message</Label>
              <Textarea
                required
                rows={4}
                value={announceForm.message}
                onChange={(e) =>
                  setAnnounceForm({ ...announceForm, message: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Batch Filter (optional)</Label>
              <Input
                value={announceForm.batch}
                onChange={(e) => setAnnounceForm({ ...announceForm, batch: e.target.value })}
                placeholder="Leave blank for all enrolled students"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAnnounceCourse(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="violet">Publish &amp; Notify</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
