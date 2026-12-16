"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AdminSubnav } from "@/components/admin/admin-subnav";
import { FileUp, FolderOpen, Plus, Trash2 } from "lucide-react";
import { formatBytes } from "@/lib/utils";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

interface ChapterRow {
  id: string;
  subject_id: string;
  title: string;
  description: string | null;
  chapter_number: number;
  estimated_minutes: number;
  subjects: { id: string; code: string; title: string; course_id: string; courses: { code: string; title: string } | null } | null;
  topics: Array<{ id: string; title: string; summary: string | null }>;
}

interface SubjectOpt {
  id: string;
  course_id: string;
  code: string;
  title: string;
}

interface CourseOpt {
  id: string;
  code: string;
  title: string;
}

interface MaterialRow {
  id: string;
  title: string;
  material_type: string;
  file_name: string | null;
  file_size_bytes: number | null;
  external_url: string | null;
  courses: { code: string; title: string } | null;
  subjects: { title: string } | null;
  chapters: { title: string } | null;
}

export default function AdminChaptersAndMaterialsPage() {
  const [chapters, setChapters] = useState<ChapterRow[]>([]);
  const [subjects, setSubjects] = useState<SubjectOpt[]>([]);
  const [courses, setCourses] = useState<CourseOpt[]>([]);
  const [materials, setMaterials] = useState<MaterialRow[]>([]);

  const [chapterDialog, setChapterDialog] = useState(false);
  const [chapterForm, setChapterForm] = useState({
    subjectId: "",
    title: "",
    description: "",
    chapterNumber: 1,
    estimatedMinutes: 45,
  });

  const [topicChapterId, setTopicChapterId] = useState<string | null>(null);
  const [topicForm, setTopicForm] = useState({ title: "", summary: "", contentMarkdown: "" });

  const [materialDialog, setMaterialDialog] = useState(false);
  const [materialForm, setMaterialForm] = useState({
    title: "",
    description: "",
    courseId: "",
    subjectId: "",
    chapterId: "",
    materialType: "pdf",
    externalUrl: "",
  });
  const [materialFile, setMaterialFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  async function loadAll() {
    const [chRes, subRes, crsRes, matRes] = await Promise.all([
      fetch("/api/admin/chapters", { cache: "no-store" }),
      fetch("/api/admin/subjects", { cache: "no-store" }),
      fetch("/api/admin/courses", { cache: "no-store" }),
      fetch("/api/admin/materials", { cache: "no-store" }),
    ]);

    if (chRes.ok) setChapters((await chRes.json()).chapters ?? []);
    if (subRes.ok) {
      const s = (await subRes.json()).subjects ?? [];
      setSubjects(s);
      if (s.length > 0 && !chapterForm.subjectId) {
        setChapterForm((p) => ({ ...p, subjectId: s[0].id }));
      }
    }
    if (crsRes.ok) {
      const c = (await crsRes.json()).courses ?? [];
      setCourses(c);
      if (c.length > 0 && !materialForm.courseId) {
        setMaterialForm((p) => ({ ...p, courseId: c[0].id }));
      }
    }
    if (matRes.ok) setMaterials((await matRes.json()).materials ?? []);
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/admin/chapters", { cache: "no-store" }),
      fetch("/api/admin/subjects", { cache: "no-store" }),
      fetch("/api/admin/courses", { cache: "no-store" }),
      fetch("/api/admin/materials", { cache: "no-store" }),
    ])
      .then(async ([chRes, subRes, crsRes, matRes]) => {
        if (!active) return;
        if (chRes.ok) setChapters((await chRes.json()).chapters ?? []);
        if (subRes.ok) {
          const s = (await subRes.json()).subjects ?? [];
          setSubjects(s);
          if (s.length > 0) {
            setChapterForm((p) => (p.subjectId ? p : { ...p, subjectId: s[0].id }));
          }
        }
        if (crsRes.ok) {
          const c = (await crsRes.json()).courses ?? [];
          setCourses(c);
          if (c.length > 0) {
            setMaterialForm((p) => (p.courseId ? p : { ...p, courseId: c[0].id }));
          }
        }
        if (matRes.ok) setMaterials((await matRes.json()).materials ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleCreateChapter(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/chapters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(chapterForm),
      });
      if (!res.ok) {
        toast.error((await res.json()).error || "Failed to add chapter.");
        return;
      }
      toast.success("Chapter created.");
      setChapterDialog(false);
      setChapterForm((p) => ({ ...p, title: "", description: "", chapterNumber: p.chapterNumber + 1 }));
      loadAll();
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateTopic(e: React.FormEvent) {
    e.preventDefault();
    if (!topicChapterId) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/chapters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "topic",
          chapterId: topicChapterId,
          ...topicForm,
        }),
      });
      if (!res.ok) {
        toast.error("Failed to create topic.");
        return;
      }
      toast.success("Topic added.");
      setTopicChapterId(null);
      setTopicForm({ title: "", summary: "", contentMarkdown: "" });
      loadAll();
    } finally {
      setSaving(false);
    }
  }

  async function handleUploadMaterial(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("title", materialForm.title);
      fd.append("description", materialForm.description);
      fd.append("courseId", materialForm.courseId);
      if (materialForm.subjectId) fd.append("subjectId", materialForm.subjectId);
      if (materialForm.chapterId) fd.append("chapterId", materialForm.chapterId);
      fd.append("materialType", materialForm.materialType);
      if (materialForm.externalUrl) fd.append("externalUrl", materialForm.externalUrl);
      if (materialFile) fd.append("file", materialFile);

      const res = await fetch("/api/admin/materials", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Upload failed.");
        return;
      }
      toast.success("Study material uploaded.");
      setMaterialDialog(false);
      setMaterialFile(null);
      setMaterialForm((p) => ({ ...p, title: "", description: "", externalUrl: "" }));
      loadAll();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Chapters, Topics &amp; Materials</h1>
          <p className="text-sm text-muted-foreground">
            Build lesson chapters, topic notes, and upload secure study resources.
          </p>
        </div>
        <div className="flex gap-2.5">
          <Button variant="outline" onClick={() => setMaterialDialog(true)} disabled={courses.length === 0}>
            <FileUp className="size-4" />
            Upload Material
          </Button>
          <Button variant="violet" onClick={() => setChapterDialog(true)} disabled={subjects.length === 0}>
            <Plus className="size-4" />
            Add Chapter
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

      <Tabs defaultValue="chapters">
        <TabsList>
          <TabsTrigger value="chapters">Chapters &amp; Topics ({chapters.length})</TabsTrigger>
          <TabsTrigger value="materials">Study Materials ({materials.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="chapters" className="space-y-4">
          {chapters.length === 0 ? (
            <EmptyState
              icon={<FolderOpen className="size-6" />}
              title="No chapters created yet"
              description="Add subjects first, then create chapters and lesson topics."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {chapters.map((ch) => (
                <Card key={ch.id}>
                  <CardHeader className="pb-3 flex flex-row items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge variant="violet">Ch {ch.chapter_number}</Badge>
                        <span className="text-xs text-muted-foreground">
                          {ch.subjects?.courses?.code} • {ch.subjects?.title}
                        </span>
                      </div>
                      <CardTitle className="mt-2 text-base">{ch.title}</CardTitle>
                    </div>
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setTopicChapterId(ch.id)}
                      >
                        + Topic
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={async () => {
                          await fetch(`/api/admin/chapters?id=${ch.id}`, { method: "DELETE" });
                          loadAll();
                        }}
                      >
                        <Trash2 className="size-4 text-red-600" />
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {ch.description ? (
                      <p className="text-xs text-muted-foreground">{ch.description}</p>
                    ) : null}
                    <div className="space-y-1.5 pt-2">
                      {(ch.topics ?? []).length === 0 ? (
                        <p className="text-xs italic text-muted-foreground">No topics yet.</p>
                      ) : (
                        ch.topics.map((tp) => (
                          <div
                            key={tp.id}
                            className="flex items-center justify-between rounded-lg bg-secondary/60 px-3 py-2 text-xs"
                          >
                            <span className="font-medium">{tp.title}</span>
                            <button
                              onClick={async () => {
                                await fetch(`/api/admin/chapters?id=${tp.id}&kind=topic`, {
                                  method: "DELETE",
                                });
                                loadAll();
                              }}
                              className="text-red-500 hover:underline"
                            >
                              Remove
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="materials">
          {materials.length === 0 ? (
            <EmptyState
              icon={<FileUp className="size-6" />}
              title="No study materials uploaded"
              description="Upload PDFs, slides, reference notes, or links for your enrolled students."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {materials.map((m) => (
                <Card key={m.id}>
                  <CardContent className="p-5 space-y-2">
                    <div className="flex items-center justify-between">
                      <Badge variant="violet">{m.material_type.toUpperCase()}</Badge>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={async () => {
                          await fetch(`/api/admin/materials?id=${m.id}`, { method: "DELETE" });
                          loadAll();
                        }}
                      >
                        <Trash2 className="size-4 text-red-600" />
                      </Button>
                    </div>
                    <h4 className="font-semibold text-foreground">{m.title}</h4>
                    <p className="text-xs text-muted-foreground">
                      {m.courses?.code} {m.subjects ? `• ${m.subjects.title}` : ""}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {m.file_name
                        ? `${m.file_name} (${formatBytes(m.file_size_bytes)})`
                        : m.external_url || "Resource"}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Add Chapter Dialog */}
      <Dialog open={chapterDialog} onOpenChange={setChapterDialog}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create Chapter</DialogTitle></DialogHeader>
          <form onSubmit={handleCreateChapter} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Subject *</Label>
              <Select
                value={chapterForm.subjectId}
                onValueChange={(v) => setChapterForm({ ...chapterForm, subjectId: v })}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {subjects.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.code} — {s.title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Chapter #</Label>
                <Input
                  type="number"
                  min={1}
                  value={chapterForm.chapterNumber}
                  onChange={(e) =>
                    setChapterForm({ ...chapterForm, chapterNumber: Number(e.target.value) })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Est. Minutes</Label>
                <Input
                  type="number"
                  min={5}
                  value={chapterForm.estimatedMinutes}
                  onChange={(e) =>
                    setChapterForm({ ...chapterForm, estimatedMinutes: Number(e.target.value) })
                  }
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Title *</Label>
              <Input
                required
                value={chapterForm.title}
                onChange={(e) => setChapterForm({ ...chapterForm, title: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea
                rows={3}
                value={chapterForm.description}
                onChange={(e) => setChapterForm({ ...chapterForm, description: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setChapterDialog(false)}>Cancel</Button>
              <Button type="submit" variant="violet" disabled={saving}>Create</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Topic Dialog */}
      <Dialog open={Boolean(topicChapterId)} onOpenChange={(o) => !o && setTopicChapterId(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Topic</DialogTitle></DialogHeader>
          <form onSubmit={handleCreateTopic} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Topic Title *</Label>
              <Input
                required
                value={topicForm.title}
                onChange={(e) => setTopicForm({ ...topicForm, title: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Summary</Label>
              <Input
                value={topicForm.summary}
                onChange={(e) => setTopicForm({ ...topicForm, summary: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Lesson Notes (Markdown / Text)</Label>
              <Textarea
                rows={5}
                value={topicForm.contentMarkdown}
                onChange={(e) =>
                  setTopicForm({ ...topicForm, contentMarkdown: e.target.value })
                }
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTopicChapterId(null)}>Cancel</Button>
              <Button type="submit" variant="violet" disabled={saving}>Save Topic</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Upload Material Dialog */}
      <Dialog open={materialDialog} onOpenChange={setMaterialDialog}>
        <DialogContent>
          <DialogHeader><DialogTitle>Upload Study Material</DialogTitle></DialogHeader>
          <form onSubmit={handleUploadMaterial} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Title *</Label>
              <Input
                required
                value={materialForm.title}
                onChange={(e) => setMaterialForm({ ...materialForm, title: e.target.value })}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Course *</Label>
                <Select
                  value={materialForm.courseId}
                  onValueChange={(v) => setMaterialForm({ ...materialForm, courseId: v })}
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
                <Label>Type</Label>
                <Select
                  value={materialForm.materialType}
                  onValueChange={(v) => setMaterialForm({ ...materialForm, materialType: v })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pdf">PDF Document</SelectItem>
                    <SelectItem value="doc">DOCX / Notes</SelectItem>
                    <SelectItem value="slide">Presentation</SelectItem>
                    <SelectItem value="image">Diagram / Image</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Attach File (max 25MB)</Label>
              <Input
                type="file"
                required
                onChange={(e) => setMaterialFile(e.target.files?.[0] ?? null)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setMaterialDialog(false)}>Cancel</Button>
              <Button type="submit" variant="violet" disabled={saving}>
                {saving ? "Uploading..." : "Save Material"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
