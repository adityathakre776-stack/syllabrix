"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, LockKeyhole, ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function SetupAdminPage() {
  const router = useRouter();
  const [status, setStatus] = useState<{
    loading: boolean;
    setupRequired: boolean;
    secretKeyConfigured: boolean;
    requiresBootstrapSecret: boolean;
  }>({
    loading: true,
    setupRequired: true,
    secretKeyConfigured: true,
    requiresBootstrapSecret: false,
  });

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    password: "",
    department: "Academic Administration",
    bootstrapSecret: "",
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch("/api/auth/setup")
      .then((r) => r.json())
      .then((d) =>
        setStatus({
          loading: false,
          setupRequired: Boolean(d.setupRequired),
          secretKeyConfigured: Boolean(d.secretKeyConfigured),
          requiresBootstrapSecret: Boolean(d.requiresBootstrapSecret),
        })
      )
      .catch(() =>
        setStatus({
          loading: false,
          setupRequired: true,
          secretKeyConfigured: false,
          requiresBootstrapSecret: false,
        })
      );
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Admin bootstrap failed.");
        return;
      }
      toast.success("Administrator account created! Sign in to launch your dashboard.");
      router.push("/login");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col syllabrix-grid-bg">
      <div className="flex items-center justify-between px-6 py-4">
        <BrandLogo href="/" />
        <ThemeToggle />
      </div>
      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <Card className="w-full max-w-md shadow-xl">
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-2xl bg-indigo-600 text-white">
              <ShieldCheck className="size-6" />
            </div>
            <CardTitle className="text-2xl font-bold">SYLLABRIX Admin Setup</CardTitle>
            <CardDescription>
              Create your initial Super Administrator account. This endpoint locks automatically
              once an admin exists.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {status.loading ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Checking setup status…
              </p>
            ) : !status.setupRequired ? (
              <div className="space-y-4 text-center py-4">
                <LockKeyhole className="mx-auto size-10 text-emerald-600" />
                <p className="text-sm text-muted-foreground">
                  An administrator is already registered. Initial setup is permanently locked.
                </p>
                <Button asChild className="w-full" variant="violet">
                  <Link href="/login">Proceed to Sign In</Link>
                </Button>
              </div>
            ) : !status.secretKeyConfigured ? (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertTriangle className="size-4 shrink-0" />
                  <span>SUPABASE_SECRET_KEY Required</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed">
                  To provision accounts securely on the server, add{" "}
                  <code className="font-mono font-semibold">SUPABASE_SECRET_KEY</code> (from
                  Supabase Dashboard → Settings → API Keys) to <code className="font-mono">.env.local</code>{" "}
                  and restart the Next.js server.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="fullName">Administrator Full Name</Label>
                  <Input
                    id="fullName"
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    placeholder="Dr. Ananya Verma"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Administrator Email</Label>
                  <Input
                    id="email"
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="admin@institution.edu"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="department">Department / Title</Label>
                  <Input
                    id="department"
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Strong Password (min 10 characters)</Label>
                  <Input
                    id="password"
                    type="password"
                    minLength={10}
                    required
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                  />
                </div>
                {status.requiresBootstrapSecret ? (
                  <div className="space-y-2">
                    <Label htmlFor="bootstrapSecret">Admin Bootstrap Secret</Label>
                    <Input
                      id="bootstrapSecret"
                      type="password"
                      required
                      value={form.bootstrapSecret}
                      onChange={(e) => setForm({ ...form, bootstrapSecret: e.target.value })}
                    />
                  </div>
                ) : null}
                <Button type="submit" variant="violet" className="w-full" disabled={submitting}>
                  {submitting ? "Creating Administrator..." : "Create Admin Account"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
