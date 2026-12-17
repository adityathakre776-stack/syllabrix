"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ShieldAlert, UserPlus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { GoogleSignInButton } from "@/components/auth/google-signin-button";
import { AuthShowcase } from "@/components/auth/auth-showcase";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function RegisterPage() {
  const router = useRouter();
  const [registrationEnabled, setRegistrationEnabled] = useState<boolean | null>(null);
  const [courses, setCourses] = useState<Array<{ id: string; code: string; title: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    username: "",
    password: "",
    courseId: "",
    branch: "",
    semester: "",
    batch: "",
  });

  useEffect(() => {
    let active = true;
    fetch("/api/auth/register", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (!active) return;
        if (d) {
          setRegistrationEnabled(Boolean(d.registrationEnabled));
          setCourses(d.courses ?? []);
        } else {
          setRegistrationEnabled(true);
        }
      })
      .catch(() => {
        if (active) setRegistrationEnabled(true);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        toast.error(
          data?.error ||
            (res.status >= 500
              ? "Server configuration error. Add Supabase environment variables in Vercel Project Settings -> Environment Variables."
              : "Registration failed.")
        );
        setLoading(false);
        return;
      }

      if (data.requiresEmailConfirm) {
        toast.success("Account created! Check your email to confirm before signing in.");
        router.replace("/login");
        return;
      }

      // Immediately sign in newly registered student so navigation feels instant
      const supabase = createClient();
      const { error: signErr } = await supabase.auth.signInWithPassword({
        email: form.email.trim().toLowerCase(),
        password: form.password,
      });

      if (!signErr) {
        toast.success("Welcome to SYLLABRIX! Redirecting to your portal…");
        router.replace("/student/dashboard");
        router.refresh();
      } else {
        toast.success("Account created! Please sign in.");
        router.replace("/login");
      }
    } catch {
      toast.error("Network error during registration.");
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col syllabrix-grid-bg">
      <div className="flex items-center justify-between px-6 py-4">
        <BrandLogo href="/" />
        <ThemeToggle />
      </div>

      <div className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-8 px-4 py-8 lg:grid-cols-2">
        <AuthShowcase />
        <div className="flex justify-center">
          <Card className="w-full max-w-lg border-border/80 shadow-xl syllabrix-fade-up">
          <CardHeader className="space-y-1 text-center">
            <CardTitle className="text-2xl font-bold">Create Student Account</CardTitle>
            <CardDescription>
              Sign up with Google or create your credentials. Super Admin can also assign your course anytime.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {registrationEnabled === false ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-center dark:border-amber-500/30 dark:bg-amber-500/10">
                <ShieldAlert className="mx-auto size-8 text-amber-600 dark:text-amber-400" />
                <h3 className="mt-3 font-semibold text-foreground">
                  Public Self-Registration Disabled
                </h3>
                <p className="mt-1.5 text-sm text-muted-foreground">
                  Your administrator has restricted registration to invited student accounts.
                  Please sign in using the credentials issued by your institution.
                </p>
                <Button className="mt-4" asChild>
                  <Link href="/login">Go to Sign In</Link>
                </Button>
              </div>
            ) : (
              <>
                <GoogleSignInButton label="Continue with Google" />

                <div className="relative flex items-center justify-center">
                  <span className="h-px w-full bg-border" />
                  <span className="shrink-0 bg-card px-3 text-xs uppercase tracking-wider text-muted-foreground">
                    or register with email
                  </span>
                  <span className="h-px w-full bg-border" />
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="fullName">Full Name</Label>
                      <Input
                        id="fullName"
                        required
                        value={form.fullName}
                        onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                        placeholder="Priya Nair"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="username">Username</Label>
                      <Input
                        id="username"
                        required
                        value={form.username}
                        onChange={(e) => setForm({ ...form, username: e.target.value })}
                        placeholder="priya_nair"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="email">Email Address</Label>
                    <Input
                      id="email"
                      type="email"
                      required
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      placeholder="priya@university.edu"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="password">Password (minimum 8 characters)</Label>
                    <Input
                      id="password"
                      type="password"
                      required
                      minLength={8}
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      placeholder="Create a strong password"
                    />
                  </div>

                  {courses.length > 0 ? (
                    <div className="space-y-2">
                      <Label>Course (Optional)</Label>
                      <Select
                        value={form.courseId || "none"}
                        onValueChange={(v) =>
                          setForm({ ...form, courseId: v === "none" ? "" : v })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Let Super Admin assign later" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Let Super Admin assign later</SelectItem>
                          {courses.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.code} — {c.title}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : null}

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="space-y-2">
                      <Label htmlFor="branch">Branch</Label>
                      <Input
                        id="branch"
                        value={form.branch}
                        onChange={(e) => setForm({ ...form, branch: e.target.value })}
                        placeholder="CSE"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="semester">Semester</Label>
                      <Input
                        id="semester"
                        value={form.semester}
                        onChange={(e) => setForm({ ...form, semester: e.target.value })}
                        placeholder="Sem 4"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="batch">Batch</Label>
                      <Input
                        id="batch"
                        value={form.batch}
                        onChange={(e) => setForm({ ...form, batch: e.target.value })}
                        placeholder="2026-A"
                      />
                    </div>
                  </div>

                  <Button type="submit" variant="violet" className="w-full" disabled={loading}>
                    <UserPlus className="size-4" />
                    {loading ? "Creating account..." : "Create Student Account"}
                  </Button>

                  <p className="text-center text-xs text-muted-foreground">
                    Already have credentials?{" "}
                    <Link href="/login" className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
                      Sign In
                    </Link>
                  </p>
                </form>
              </>
            )}
          </CardContent>
        </Card>
        </div>
      </div>
    </div>
  );
}
