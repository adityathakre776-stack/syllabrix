"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { BookOpen, KeyRound, Palette, Save, Shield, Upload } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function StudentProfilePage() {
  const [profile, setProfile] = useState<{
    full_name: string;
    email: string;
    phone: string | null;
    avatar_url: string | null;
  } | null>(null);
  const [student, setStudent] = useState<{
    student_id_code: string;
    username: string;
    branch: string | null;
    semester: string | null;
    batch: string | null;
  } | null>(null);
  const [courses, setCourses] = useState<Array<{ id: string; code: string; title: string }>>([]);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    const res = await fetch("/api/student/profile", { cache: "no-store" });
    if (!res.ok) return;
    const d = await res.json();
    setProfile(d.profile);
    setStudent(d.student);
    setFullName(d.profile?.full_name || "");
    setPhone(d.profile?.phone || "");
    const list = (d.enrollments ?? [])
      .map((e: { courses?: { id: string; code: string; title: string } | null }) => e.courses)
      .filter(Boolean);
    setCourses(list);
  }

  useEffect(() => {
    let active = true;
    fetch("/api/student/profile", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (!active || !d) return;
        setProfile(d.profile);
        setStudent(d.student);
        setFullName(d.profile?.full_name || "");
        setPhone(d.profile?.phone || "");
        const list = (d.enrollments ?? [])
          .map((e: { courses?: { id: string; code: string; title: string } | null }) => e.courses)
          .filter(Boolean);
        setCourses(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/student/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, phone }),
      });
      if (!res.ok) {
        toast.error("Failed to update profile.");
        return;
      }
      toast.success("Profile updated.");
      load();
    } finally {
      setSaving(false);
    }
  }

  async function handleAvatarUpload(file: File) {
    const fd = new FormData();
    fd.append("avatar", file);
    const res = await fetch("/api/student/profile", { method: "PATCH", body: fd });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Avatar upload failed.");
      return;
    }
    toast.success("Avatar updated!");
    load();
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Student Profile</h1>
        <p className="text-sm text-muted-foreground">
          Your student ID, assigned courses, contact information, theme, and password settings.
        </p>
      </div>

      <Card>
        <CardContent className="flex flex-col items-start gap-5 p-6 sm:flex-row sm:items-center">
          <Avatar className="size-20">
            {profile?.avatar_url ? (
              <AvatarImage src={profile.avatar_url} alt={fullName} />
            ) : null}
            <AvatarFallback className="text-xl">
              {fullName.slice(0, 2).toUpperCase() || "ST"}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold">{profile?.full_name || "Loading…"}</h2>
              {student?.student_id_code ? (
                <Badge variant="violet">{student.student_id_code}</Badge>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">
              {student ? `@${student.username} • ` : ""}
              {profile?.email}
              {student?.branch ? ` • ${student.branch}` : ""}
              {student?.semester ? ` • ${student.semester}` : ""}
              {student?.batch ? ` • Batch ${student.batch}` : ""}
            </p>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-secondary">
              <Upload className="size-3.5" />
              Change Avatar (max 2MB)
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleAvatarUpload(f);
                }}
              />
            </label>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <BookOpen className="size-4 text-blue-700" />
            Assigned Courses
          </CardTitle>
          <CardDescription>
            Courses assigned to your account by your Super Admin.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {courses.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No course assigned yet. Your Super Admin will assign your course shortly.
            </p>
          ) : (
            courses.map((c) => (
              <Badge key={c.id} variant="secondary" className="px-3 py-1 text-xs">
                {c.code} — {c.title}
              </Badge>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Contact Details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Full Name</Label>
                <Input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Phone</Label>
                <Input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 ..."
                />
              </div>
            </div>
            <Button type="submit" variant="violet" disabled={saving}>
              <Save className="size-4" />
              {saving ? "Saving..." : "Save Profile"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Palette className="size-4 text-indigo-600" />
              Theme
            </CardTitle>
            <CardDescription>Switch between light and dark mode.</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Appearance</span>
            <ThemeToggle />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Shield className="size-4 text-emerald-600" />
              Security
            </CardTitle>
            <CardDescription>Update or rotate your password anytime.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm" asChild>
              <Link href="/change-password">
                <KeyRound className="size-4" />
                Change Password
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
