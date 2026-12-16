"use client";

import { useEffect, useMemo, useState } from "react";
import Papa from "papaparse";
import { toast } from "sonner";
import {
  Activity,
  BookOpen,
  Copy,
  Download,
  Edit,
  KeyRound,
  Plus,
  Search,
  Trash2,
  Upload,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import { formatDate, formatDateTime } from "@/lib/utils";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface StudentRow {
  id: string;
  user_id: string;
  student_id_code: string;
  username: string;
  enrollment_number: string | null;
  branch: string | null;
  semester: string | null;
  batch: string | null;
  guardian_email: string | null;
  streak_days: number;
  total_xp: number;
  is_active: boolean;
  created_at: string;
  profiles: {
    id: string;
    email: string;
    full_name: string;
    phone: string | null;
    is_active: boolean;
    must_change_password: boolean;
    last_login_at: string | null;
  };
  enrollments: Array<{
    id: string;
    course_id: string;
    courses: { id: string; code: string; title: string } | null;
  }>;
}

interface CourseOption {
  id: string;
  code: string;
  title: string;
}

export default function AdminStudentsPage() {
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [courseFilter, setCourseFilter] = useState("all");
  const [batchFilter, setBatchFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [bulkCourseId, setBulkCourseId] = useState("");
  const [bulkAssigning, setBulkAssigning] = useState(false);

  // Create Dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [createForm, setCreateForm] = useState({
    fullName: "",
    email: "",
    username: "",
    studentIdCode: "",
    enrollmentNumber: "",
    branch: "",
    semester: "",
    batch: "",
    phone: "",
    guardianEmail: "",
    temporaryPassword: "",
    courseIds: [] as string[],
    sendWelcomeEmail: true,
  });

  // One-time Credential Modal
  const [revealedCreds, setRevealedCreds] = useState<{
    title: string;
    items: Array<{ label: string; value: string }>;
  } | null>(null);

  // Edit Dialog
  const [editing, setEditing] = useState<StudentRow | null>(null);
  const [editForm, setEditForm] = useState({
    fullName: "",
    phone: "",
    enrollmentNumber: "",
    branch: "",
    semester: "",
    batch: "",
    guardianEmail: "",
    courseIds: [] as string[],
  });

  // CSV Import Dialog
  const [importOpen, setImportOpen] = useState(false);
  const [csvRows, setCsvRows] = useState<Array<Record<string, string>>>([]);
  const [importSendEmails, setImportSendEmails] = useState(false);
  const [importCourseIds, setImportCourseIds] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);

  // Activity Drawer/Dialog
  const [activityStudent, setActivityStudent] = useState<{
    student: StudentRow;
    attempts: Array<{
      id: string;
      status: string;
      obtained_marks: number;
      total_marks: number;
      percentage: number;
      submitted_at: string | null;
      correct_count?: number;
      incorrect_count?: number;
      time_taken_seconds?: number;
      examinations: { title: string } | null;
    }>;
    submissions: Array<{
      id: string;
      status: string;
      marks_obtained: number | null;
      submitted_at: string;
      assignments: { title: string; max_marks: number } | null;
    }>;
  } | null>(null);

  async function loadAll() {
    setLoading(true);
    try {
      const [stuRes, crsRes] = await Promise.all([
        fetch("/api/admin/students", { cache: "no-store" }),
        fetch("/api/admin/courses", { cache: "no-store" }).catch(() => null),
      ]);
      if (stuRes.ok) {
        const d = await stuRes.json();
        setStudents(d.students ?? []);
      }
      if (crsRes && crsRes.ok) {
        const cd = await crsRes.json();
        setCourses(cd.courses ?? []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/admin/students", { cache: "no-store" }),
      fetch("/api/admin/courses", { cache: "no-store" }).catch(() => null),
    ])
      .then(async ([stuRes, crsRes]) => {
        if (!active) return;
        if (stuRes.ok) {
          const d = await stuRes.json();
          setStudents(d.students ?? []);
        }
        if (crsRes && crsRes.ok) {
          const cd = await crsRes.json();
          setCourses(cd.courses ?? []);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const batches = useMemo(() => {
    const s = new Set<string>();
    students.forEach((st) => {
      if (st.batch) s.add(st.batch);
    });
    return Array.from(s).sort();
  }, [students]);

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return students.filter((st) => {
      if (courseFilter === "unassigned" && st.enrollments.length > 0) return false;
      if (
        courseFilter !== "all" &&
        courseFilter !== "unassigned" &&
        !st.enrollments.some((e) => e.course_id === courseFilter)
      ) {
        return false;
      }
      if (batchFilter !== "all" && st.batch !== batchFilter) return false;
      if (statusFilter === "active" && !st.is_active) return false;
      if (statusFilter === "inactive" && st.is_active) return false;
      if (!query) return true;
      return (
        st.profiles.full_name.toLowerCase().includes(query) ||
        st.profiles.email.toLowerCase().includes(query) ||
        st.student_id_code.toLowerCase().includes(query) ||
        st.username.toLowerCase().includes(query) ||
        (st.enrollment_number || "").toLowerCase().includes(query)
      );
    });
  }, [students, q, courseFilter, batchFilter, statusFilter]);

  const courseCounts = useMemo(() => {
    const map = new Map<string, number>();
    let unassigned = 0;
    students.forEach((st) => {
      if (st.enrollments.length === 0) {
        unassigned += 1;
      } else {
        st.enrollments.forEach((e) => {
          map.set(e.course_id, (map.get(e.course_id) ?? 0) + 1);
        });
      }
    });
    return { map, unassigned };
  }, [students]);

  async function handleBulkAssignCourse(replaceExisting: boolean) {
    if (!bulkCourseId || selectedStudentIds.length === 0) {
      toast.error("Select students and a target course first.");
      return;
    }
    setBulkAssigning(true);
    try {
      const res = await fetch("/api/admin/students", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "bulk_assign_course",
          studentIds: selectedStudentIds,
          courseId: bulkCourseId,
          replaceExisting,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Bulk course assignment failed.");
        return;
      }
      toast.success(`Assigned course to ${selectedStudentIds.length} student(s).`);
      setSelectedStudentIds([]);
      loadAll();
    } finally {
      setBulkAssigning(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...createForm,
          temporaryPassword: createForm.temporaryPassword.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to create student.");
        return;
      }
      setCreateOpen(false);
      setRevealedCreds({
        title: "Student Account Provisioned",
        items: [
          { label: "Student ID", value: data.student.student_id_code },
          { label: "Username", value: data.student.username },
          { label: "Email", value: createForm.email },
          { label: "Temporary Password", value: data.temporaryPassword },
        ],
      });
      setCreateForm({
        fullName: "",
        email: "",
        username: "",
        studentIdCode: "",
        enrollmentNumber: "",
        branch: "",
        semester: "",
        batch: "",
        phone: "",
        guardianEmail: "",
        temporaryPassword: "",
        courseIds: [],
        sendWelcomeEmail: true,
      });
      toast.success("Student account created.");
      loadAll();
    } finally {
      setSaving(false);
    }
  }

  function openEdit(st: StudentRow) {
    setEditing(st);
    setEditForm({
      fullName: st.profiles.full_name,
      phone: st.profiles.phone || "",
      enrollmentNumber: st.enrollment_number || "",
      branch: st.branch || "",
      semester: st.semester || "",
      batch: st.batch || "",
      guardianEmail: st.guardian_email || "",
      courseIds: st.enrollments.map((e) => e.course_id),
    });
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const res1 = await fetch(`/api/admin/students/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update",
          fullName: editForm.fullName,
          phone: editForm.phone || null,
          enrollmentNumber: editForm.enrollmentNumber || null,
          branch: editForm.branch || null,
          semester: editForm.semester || null,
          batch: editForm.batch || null,
          guardianEmail: editForm.guardianEmail || null,
        }),
      });
      const res2 = await fetch(`/api/admin/students/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "assign_courses",
          courseIds: editForm.courseIds,
        }),
      });
      if (!res1.ok || !res2.ok) {
        toast.error("Failed to save student updates.");
        return;
      }
      toast.success("Student updated successfully.");
      setEditing(null);
      loadAll();
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(st: StudentRow) {
    const res = await fetch(`/api/admin/students/${st.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle_active", isActive: !st.is_active }),
    });
    if (!res.ok) {
      toast.error("Failed to update student status.");
      return;
    }
    toast.success(st.is_active ? "Student deactivated." : "Student activated.");
    loadAll();
  }

  async function handleResetPassword(st: StudentRow) {
    const res = await fetch(`/api/admin/students/${st.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset_password" }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Password reset failed.");
      return;
    }
    setRevealedCreds({
      title: `Password Reset for ${st.profiles.full_name}`,
      items: [
        { label: "Student ID", value: st.student_id_code },
        { label: "Email", value: st.profiles.email },
        { label: "New Temporary Password", value: data.temporaryPassword },
      ],
    });
    toast.success("Temporary password generated.");
  }

  async function handleDelete(st: StudentRow) {
    if (!confirm(`Deactivate and archive ${st.profiles.full_name} (${st.student_id_code})?`)) {
      return;
    }
    const res = await fetch(`/api/admin/students/${st.id}`, { method: "DELETE" });
    if (!res.ok) {
      toast.error("Failed to archive student.");
      return;
    }
    toast.success("Student archived.");
    loadAll();
  }

  async function handleViewActivity(st: StudentRow) {
    const res = await fetch(`/api/admin/students/${st.id}`);
    if (!res.ok) {
      toast.error("Unable to load student activity.");
      return;
    }
    const d = await res.json();
    setActivityStudent({
      student: st,
      attempts: d.attempts ?? [],
      submissions: d.submissions ?? [],
    });
  }

  function handleExportCsv() {
    const csv = Papa.unparse(
      filtered.map((st) => ({
        student_id_code: st.student_id_code,
        full_name: st.profiles.full_name,
        email: st.profiles.email,
        username: st.username,
        enrollment_number: st.enrollment_number || "",
        branch: st.branch || "",
        semester: st.semester || "",
        batch: st.batch || "",
        status: st.is_active ? "Active" : "Inactive",
        streak_days: st.streak_days,
        total_xp: st.total_xp,
        enrolled_courses: st.enrollments.map((e) => e.courses?.code).filter(Boolean).join("; "),
      }))
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `syllabrix-students-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleCsvFile(file: File) {
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        setCsvRows(results.data);
        toast.success(`Parsed ${results.data.length} student rows from CSV.`);
      },
      error: () => toast.error("Unable to parse CSV file."),
    });
  }

  async function handleBulkImport() {
    if (csvRows.length === 0) return;
    setImporting(true);
    try {
      const normalized = csvRows
        .map((r) => ({
          fullName: (r.full_name || r.fullName || r.name || "").trim(),
          email: (r.email || "").trim(),
          username: (r.username || "").trim() || undefined,
          studentIdCode: (r.student_id_code || r.studentId || "").trim() || undefined,
          enrollmentNumber: (r.enrollment_number || "").trim() || undefined,
          branch: (r.branch || "").trim() || undefined,
          semester: (r.semester || "").trim() || undefined,
          batch: (r.batch || "").trim() || undefined,
        }))
        .filter((r) => r.fullName && r.email);

      const res = await fetch("/api/admin/students/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rows: normalized,
          sendEmails: importSendEmails,
          courseIds: importCourseIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Bulk import failed.");
        return;
      }

      toast.success(
        `Imported ${data.imported?.length ?? 0} students (${data.errors?.length ?? 0} failed).`
      );

      if (data.imported?.length > 0) {
        const credsCsv = Papa.unparse(data.imported);
        const blob = new Blob([credsCsv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "syllabrix-imported-student-credentials.csv";
        a.click();
        URL.revokeObjectURL(url);
      }

      setImportOpen(false);
      setCsvRows([]);
      loadAll();
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Student Management</h1>
          <p className="text-sm text-muted-foreground">
            Provision accounts, issue temporary credentials, manage batches, and monitor activity.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Button variant="outline" onClick={handleExportCsv} disabled={filtered.length === 0}>
            <Download className="size-4" />
            Export CSV
          </Button>
          <Button variant="outline" onClick={() => setImportOpen(true)}>
            <Upload className="size-4" />
            Import CSV
          </Button>
          <Button variant="violet" onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" />
            Add Student
          </Button>
        </div>
      </div>

      {/* Course Grouping Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setCourseFilter("all")}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            courseFilter === "all"
              ? "bg-primary text-primary-foreground"
              : "border border-border bg-card text-muted-foreground hover:bg-secondary"
          }`}
        >
          All Students ({students.length})
        </button>
        {courses.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCourseFilter(c.id)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              courseFilter === c.id
                ? "bg-primary text-primary-foreground"
                : "border border-border bg-card text-muted-foreground hover:bg-secondary"
            }`}
          >
            {c.code} ({courseCounts.map.get(c.id) ?? 0})
          </button>
        ))}
        <button
          type="button"
          onClick={() => setCourseFilter("unassigned")}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            courseFilter === "unassigned"
              ? "bg-amber-600 text-white"
              : "border border-border bg-card text-muted-foreground hover:bg-secondary"
          }`}
        >
          Unassigned ({courseCounts.unassigned})
        </button>
      </div>

      {/* Bulk Course Assignment Bar */}
      {selectedStudentIds.length > 0 && courses.length > 0 ? (
        <Card className="border-indigo-300 bg-indigo-50/70 dark:border-indigo-500/30 dark:bg-indigo-500/10">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm font-semibold">
              {selectedStudentIds.length} student(s) selected
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Select value={bulkCourseId} onValueChange={setBulkCourseId}>
                <SelectTrigger className="w-56 bg-background">
                  <SelectValue placeholder="Choose target course..." />
                </SelectTrigger>
                <SelectContent>
                  {courses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.code} — {c.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                size="sm"
                variant="violet"
                disabled={bulkAssigning || !bulkCourseId}
                onClick={() => handleBulkAssignCourse(false)}
              >
                Add Course
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={bulkAssigning || !bulkCourseId}
                onClick={() => handleBulkAssignCourse(true)}
              >
                Set Exclusive Course
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setSelectedStudentIds([])}
              >
                Clear
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Filters */}
      <Card>
        <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by name, email, student ID, username, enrollment..."
              className="pl-9"
            />
          </div>
          <Select value={batchFilter} onValueChange={setBatchFilter}>
            <SelectTrigger className="w-full sm:w-44">
              <SelectValue placeholder="All Batches" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Batches</SelectItem>
              {batches.map((b) => (
                <SelectItem key={b} value={b}>{b}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full sm:w-36">
              <SelectValue placeholder="All Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            Registered Students ({filtered.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="space-y-3 p-6">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Users className="size-6" />}
                title="No students match your filters"
                description="Add a new student account or import an entire cohort via CSV."
                action={
                  <Button variant="violet" onClick={() => setCreateOpen(true)}>
                    <Plus className="size-4" />
                    Add Student
                  </Button>
                }
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <Checkbox
                      checked={
                        filtered.length > 0 &&
                        filtered.every((st) => selectedStudentIds.includes(st.id))
                      }
                      onCheckedChange={(checked) => {
                        if (checked) {
                          setSelectedStudentIds(filtered.map((st) => st.id));
                        } else {
                          setSelectedStudentIds([]);
                        }
                      }}
                      aria-label="Select all students"
                    />
                  </TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>ID / Username</TableHead>
                  <TableHead>Academic</TableHead>
                  <TableHead>Courses</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((st) => (
                  <TableRow key={st.id}>
                    <TableCell>
                      <Checkbox
                        checked={selectedStudentIds.includes(st.id)}
                        onCheckedChange={(checked) =>
                          setSelectedStudentIds((prev) =>
                            checked
                              ? [...prev, st.id]
                              : prev.filter((id) => id !== st.id)
                          )
                        }
                        aria-label={`Select ${st.profiles.full_name}`}
                      />
                    </TableCell>
                    <TableCell>
                      <p className="font-semibold text-foreground">{st.profiles.full_name}</p>
                      <p className="text-xs text-muted-foreground">{st.profiles.email}</p>
                    </TableCell>
                    <TableCell>
                      <p className="font-mono text-xs font-semibold">{st.student_id_code}</p>
                      <p className="text-xs text-muted-foreground">@{st.username}</p>
                    </TableCell>
                    <TableCell className="text-xs">
                      <p>{st.branch || "—"} {st.semester ? `• ${st.semester}` : ""}</p>
                      {st.batch ? <Badge variant="secondary" className="mt-1">{st.batch}</Badge> : null}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {st.enrollments.length === 0 ? (
                          <Badge variant="warning">Unassigned</Badge>
                        ) : (
                          st.enrollments.map((en) => (
                            <Badge key={en.id} variant="violet" className="text-[11px]">
                              <BookOpen className="mr-1 size-3" />
                              {en.courses?.code || "Course"}
                            </Badge>
                          ))
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1 items-start">
                        <Badge variant={st.is_active ? "success" : "destructive"}>
                          {st.is_active ? "Active" : "Inactive"}
                        </Badge>
                        {st.profiles.must_change_password ? (
                          <Badge variant="warning">Temp Password</Badge>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          title="View Activity"
                          onClick={() => handleViewActivity(st)}
                        >
                          <Activity className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Edit Student"
                          onClick={() => openEdit(st)}
                        >
                          <Edit className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Reset Password"
                          onClick={() => handleResetPassword(st)}
                        >
                          <KeyRound className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title={st.is_active ? "Deactivate" : "Activate"}
                          onClick={() => handleToggleActive(st)}
                        >
                          {st.is_active ? (
                            <UserX className="size-4 text-amber-600" />
                          ) : (
                            <UserCheck className="size-4 text-emerald-600" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Archive Student"
                          onClick={() => handleDelete(st)}
                        >
                          <Trash2 className="size-4 text-red-600" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Create Student Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create Student Account</DialogTitle>
            <DialogDescription>
              Generates a secure temporary password and requires password update on first sign-in.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Full Name *</Label>
                <Input
                  required
                  value={createForm.fullName}
                  onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })}
                  placeholder="Rohan Kulkarni"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Email *</Label>
                <Input
                  type="email"
                  required
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                  placeholder="rohan@university.edu"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Branch</Label>
                <Input
                  value={createForm.branch}
                  onChange={(e) => setCreateForm({ ...createForm, branch: e.target.value })}
                  placeholder="Computer Science"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Semester</Label>
                <Input
                  value={createForm.semester}
                  onChange={(e) => setCreateForm({ ...createForm, semester: e.target.value })}
                  placeholder="Sem 4"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Batch</Label>
                <Input
                  value={createForm.batch}
                  onChange={(e) => setCreateForm({ ...createForm, batch: e.target.value })}
                  placeholder="2026-A"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Custom Temporary Password (leave blank to auto-generate)</Label>
                <Input
                  type="text"
                  value={createForm.temporaryPassword}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, temporaryPassword: e.target.value })
                  }
                  placeholder="Auto-generated strong password"
                />
              </div>
            </div>

            {courses.length > 0 ? (
              <div className="space-y-2">
                <Label>Enroll in Courses</Label>
                <div className="grid max-h-36 gap-2 overflow-y-auto rounded-xl border border-border p-3 sm:grid-cols-2">
                  {courses.map((c) => {
                    const checked = createForm.courseIds.includes(c.id);
                    return (
                      <label key={c.id} className="flex items-center gap-2 text-xs cursor-pointer">
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(v) => {
                            setCreateForm((prev) => ({
                              ...prev,
                              courseIds: v
                                ? [...prev.courseIds, c.id]
                                : prev.courseIds.filter((id) => id !== c.id),
                            }));
                          }}
                        />
                        <span className="truncate">{c.code} — {c.title}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <Checkbox
                checked={createForm.sendWelcomeEmail}
                onCheckedChange={(v) =>
                  setCreateForm({ ...createForm, sendWelcomeEmail: Boolean(v) })
                }
              />
              <span>Queue &amp; send welcome credentials email (if SMTP configured)</span>
            </label>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="violet" disabled={saving}>
                {saving ? "Provisioning..." : "Create Student"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Student Dialog */}
      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Edit Student: {editing?.student_id_code}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Full Name</Label>
                <Input
                  required
                  value={editForm.fullName}
                  onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Phone</Label>
                <Input
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Enrollment Number</Label>
                <Input
                  value={editForm.enrollmentNumber}
                  onChange={(e) =>
                    setEditForm({ ...editForm, enrollmentNumber: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Branch</Label>
                <Input
                  value={editForm.branch}
                  onChange={(e) => setEditForm({ ...editForm, branch: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Semester</Label>
                <Input
                  value={editForm.semester}
                  onChange={(e) => setEditForm({ ...editForm, semester: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Batch</Label>
                <Input
                  value={editForm.batch}
                  onChange={(e) => setEditForm({ ...editForm, batch: e.target.value })}
                />
              </div>
            </div>

            {courses.length > 0 ? (
              <div className="space-y-2">
                <Label>Course Enrollments</Label>
                <div className="grid max-h-36 gap-2 overflow-y-auto rounded-xl border border-border p-3 sm:grid-cols-2">
                  {courses.map((c) => (
                    <label key={c.id} className="flex items-center gap-2 text-xs cursor-pointer">
                      <Checkbox
                        checked={editForm.courseIds.includes(c.id)}
                        onCheckedChange={(v) =>
                          setEditForm((prev) => ({
                            ...prev,
                            courseIds: v
                              ? [...prev.courseIds, c.id]
                              : prev.courseIds.filter((id) => id !== c.id),
                          }))
                        }
                      />
                      <span className="truncate">{c.code} — {c.title}</span>
                    </label>
                  ))}
                </div>
              </div>
            ) : null}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="violet" disabled={saving}>
                {saving ? "Saving..." : "Save Changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* CSV Import Dialog */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Bulk Import Students (CSV)</DialogTitle>
            <DialogDescription>
              CSV headers supported: <code>full_name, email, username, student_id_code, enrollment_number, branch, semester, batch</code>.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleCsvFile(f);
              }}
            />
            {csvRows.length > 0 ? (
              <p className="text-sm font-medium text-emerald-600">
                Ready to import {csvRows.length} rows. A downloadable CSV of temporary credentials
                will be generated upon completion.
              </p>
            ) : null}

            {courses.length > 0 ? (
              <div className="space-y-2">
                <Label>Auto-Enroll Imported Students Into Courses</Label>
                <div className="grid max-h-32 gap-2 overflow-y-auto rounded-xl border border-border p-3">
                  {courses.map((c) => (
                    <label key={c.id} className="flex items-center gap-2 text-xs cursor-pointer">
                      <Checkbox
                        checked={importCourseIds.includes(c.id)}
                        onCheckedChange={(v) =>
                          setImportCourseIds((prev) =>
                            v ? [...prev, c.id] : prev.filter((id) => id !== c.id)
                          )
                        }
                      />
                      <span>{c.code} — {c.title}</span>
                    </label>
                  ))}
                </div>
              </div>
            ) : null}

            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <Checkbox
                checked={importSendEmails}
                onCheckedChange={(v) => setImportSendEmails(Boolean(v))}
              />
              <span>Send welcome credentials email to each imported student</span>
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setImportOpen(false)}>Cancel</Button>
            <Button
              variant="violet"
              disabled={csvRows.length === 0 || importing}
              onClick={handleBulkImport}
            >
              {importing ? "Importing..." : `Import ${csvRows.length} Students`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* One-time Credentials Reveal Dialog */}
      <Dialog open={Boolean(revealedCreds)} onOpenChange={(o) => !o && setRevealedCreds(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{revealedCreds?.title}</DialogTitle>
            <DialogDescription>
              Copy and share these credentials securely. Plaintext passwords are never stored or
              shown again after closing.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2.5 rounded-xl border border-border bg-secondary/40 p-4">
            {revealedCreds?.items.map((item) => (
              <div key={item.label} className="flex items-center justify-between gap-2 text-sm">
                <span className="text-muted-foreground">{item.label}</span>
                <div className="flex items-center gap-2">
                  <code className="font-mono font-semibold text-foreground">{item.value}</code>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-7"
                    onClick={() => {
                      navigator.clipboard.writeText(item.value);
                      toast.success(`Copied ${item.label}`);
                    }}
                  >
                    <Copy className="size-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="violet" onClick={() => setRevealedCreds(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Student Activity Dialog */}
      <Dialog open={Boolean(activityStudent)} onOpenChange={(o) => !o && setActivityStudent(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              Activity — {activityStudent?.student.profiles.full_name}
            </DialogTitle>
            <DialogDescription>
              {activityStudent?.student.student_id_code} • Streak:{" "}
              {activityStudent?.student.streak_days}d • XP: {activityStudent?.student.total_xp} •
              Last Login: {formatDateTime(activityStudent?.student.profiles.last_login_at)}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-5">
            {activityStudent ? (() => {
              const completed = activityStudent.attempts.filter((a) => a.status !== "in_progress");
              const right = completed.reduce((s, a) => s + Number(a.correct_count ?? 0), 0);
              const wrong = completed.reduce((s, a) => s + Number(a.incorrect_count ?? 0), 0);
              const solved = right + wrong;
              const mins = Math.round(
                completed.reduce((s, a) => s + Number(a.time_taken_seconds ?? 0), 0) / 60
              );
              const acc = solved > 0 ? Math.round((right / solved) * 100) : 0;
              return (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg border border-border bg-secondary/40 p-2.5 text-center">
                    <p className="text-[11px] text-muted-foreground">Tests Solved</p>
                    <p className="mt-0.5 text-lg font-bold">{completed.length}</p>
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/40 p-2.5 text-center">
                    <p className="text-[11px] text-muted-foreground">MCQs Solved</p>
                    <p className="mt-0.5 text-lg font-bold">{solved}</p>
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/40 p-2.5 text-center">
                    <p className="text-[11px] text-muted-foreground">MCQ Accuracy</p>
                    <p className="mt-0.5 text-lg font-bold text-emerald-600">{acc}%</p>
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/40 p-2.5 text-center">
                    <p className="text-[11px] text-muted-foreground">Active Time</p>
                    <p className="mt-0.5 text-lg font-bold">{mins}m</p>
                  </div>
                </div>
              );
            })() : null}
            <div>
              <h4 className="text-sm font-semibold mb-2">Recent Examination Attempts</h4>
              {activityStudent?.attempts.length === 0 ? (
                <p className="text-xs text-muted-foreground">No exam attempts yet.</p>
              ) : (
                <div className="space-y-2">
                  {activityStudent?.attempts.map((a) => (
                    <div key={a.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs">
                      <span>{a.examinations?.title || "Examination"}</span>
                      <span className="font-mono">
                        {a.obtained_marks}/{a.total_marks} ({a.percentage}%) • {a.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <h4 className="text-sm font-semibold mb-2">Recent Assignment Submissions</h4>
              {activityStudent?.submissions.length === 0 ? (
                <p className="text-xs text-muted-foreground">No assignment submissions yet.</p>
              ) : (
                <div className="space-y-2">
                  {activityStudent?.submissions.map((s) => (
                    <div key={s.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs">
                      <span>{s.assignments?.title || "Assignment"} ({formatDate(s.submitted_at)})</span>
                      <span className="font-mono">
                        {s.marks_obtained ?? "Pending"} / {s.assignments?.max_marks ?? "—"} ({s.status})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
