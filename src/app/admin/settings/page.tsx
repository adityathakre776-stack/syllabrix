"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AdminSubnav } from "@/components/admin/admin-subnav";
import { Cpu, Globe, Mail, Save, Settings, ShieldCheck } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

export default function AdminSettingsPage() {
  const [health, setHealth] = useState<{
    hasAdminSecretKey: boolean;
    googleOAuthEnabled?: boolean;
    ai: { configured: boolean; provider: string | null; model: string | null };
    smtp: { configured: boolean; host: string | null; fromEmail: string };
  } | null>(null);

  const [institutionName, setInstitutionName] = useState("SYLLABRIX Academy");
  const [allowReg, setAllowReg] = useState(true);
  const [studentQuota, setStudentQuota] = useState(30);
  const [adminQuota, setAdminQuota] = useState(200);
  const [defaultInstructions, setDefaultInstructions] = useState("");
  const [contacts, setContacts] = useState<
    Array<{ id: string; name: string; email: string; subject: string; message: string; created_at: string }>
  >([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/settings", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (!active || !d) return;
        setHealth(d.health ?? null);
        setContacts(d.contactMessages ?? []);

        const map = new Map<string, unknown>(
          (d.settings ?? []).map((s: { key: string; value: unknown }) => [s.key, s.value])
        );
        if (typeof map.get("institution_name") === "string") {
          setInstitutionName(map.get("institution_name") as string);
        }
        if (map.has("allow_student_registration")) {
          setAllowReg(Boolean(map.get("allow_student_registration")));
        }
        if (typeof map.get("ai_daily_student_quota") === "number") {
          setStudentQuota(map.get("ai_daily_student_quota") as number);
        }
        if (typeof map.get("ai_daily_admin_quota") === "number") {
          setAdminQuota(map.get("ai_daily_admin_quota") as number);
        }
        if (typeof map.get("default_exam_instructions") === "string") {
          setDefaultInstructions(map.get("default_exam_instructions") as string);
        }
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
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          updates: [
            { key: "institution_name", value: institutionName, isPublic: true },
            { key: "allow_student_registration", value: allowReg, isPublic: true },
            { key: "ai_daily_student_quota", value: Number(studentQuota), isPublic: false },
            { key: "ai_daily_admin_quota", value: Number(adminQuota), isPublic: false },
            { key: "default_exam_instructions", value: defaultInstructions, isPublic: true },
          ],
        }),
      });
      if (!res.ok) {
        toast.error("Failed to save settings.");
        return;
      }
      toast.success("Platform settings saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Settings className="size-6 text-indigo-600" />
          System Settings &amp; Integrations
        </h1>
        <p className="text-sm text-muted-foreground">
          Control registration policies, AI quotas, institution branding, and verify server secrets.
        </p>
      </div>

      <AdminSubnav
        items={[
          { label: "System Settings", href: "/admin/settings" },
          { label: "Email Centre", href: "/admin/email-centre" },
          { label: "Audit Logs", href: "/admin/audit-logs" },
        ]}
      />

      {/* Integration Status Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <ShieldCheck className="size-5 text-emerald-600" />
              <Badge variant={health?.hasAdminSecretKey ? "success" : "warning"}>
                {health?.hasAdminSecretKey ? "Configured" : "Missing"}
              </Badge>
            </div>
            <p className="font-semibold text-sm">Supabase Server Secret</p>
            <p className="text-xs text-muted-foreground">
              Required for admin account provisioning, password resets &amp; secure exam grading.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <Globe className="size-5 text-sky-600" />
              <Badge variant={health?.googleOAuthEnabled ? "success" : "warning"}>
                {health?.googleOAuthEnabled ? "Enabled" : "Setup Needed"}
              </Badge>
            </div>
            <p className="font-semibold text-sm">Google OAuth Sign-In</p>
            <p className="text-xs text-muted-foreground">
              {health?.googleOAuthEnabled
                ? "Students can sign in with Continue with Google."
                : "Enable Google provider + Client ID/Secret in Supabase Auth Providers."}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <Cpu className="size-5 text-indigo-600" />
              <Badge variant={health?.ai.configured ? "success" : "warning"}>
                {health?.ai.configured ? `${health.ai.provider}` : "Not Set"}
              </Badge>
            </div>
            <p className="font-semibold text-sm">AI Provider Adapter</p>
            <p className="text-xs text-muted-foreground">
              {health?.ai.configured
                ? `Active model: ${health.ai.model}`
                : "Set GEMINI_API_KEY or OPENAI_API_KEY on server."}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <Mail className="size-5 text-blue-600" />
              <Badge variant={health?.smtp.configured ? "success" : "warning"}>
                {health?.smtp.configured ? "Connected" : "Not Set"}
              </Badge>
            </div>
            <p className="font-semibold text-sm">SMTP Mailer</p>
            <p className="text-xs text-muted-foreground">
              {health?.smtp.configured
                ? `${health.smtp.host} (${health.smtp.fromEmail})`
                : "Set SMTP_HOST, SMTP_USER, SMTP_PASS in server env."}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Platform Form */}
      <Card>
        <CardHeader>
          <CardTitle>Platform Policies</CardTitle>
          <CardDescription>Stored securely in PostgreSQL system_settings.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Institution Name</Label>
                <Input
                  value={institutionName}
                  onChange={(e) => setInstitutionName(e.target.value)}
                />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-border p-3.5">
                <div>
                  <p className="text-sm font-medium">Public Student Registration</p>
                  <p className="text-xs text-muted-foreground">Allow students to sign up at /register</p>
                </div>
                <Switch checked={allowReg} onCheckedChange={setAllowReg} />
              </div>
              <div className="space-y-1.5">
                <Label>Daily Student AI Request Quota</Label>
                <Input
                  type="number"
                  min={1}
                  value={studentQuota}
                  onChange={(e) => setStudentQuota(Number(e.target.value))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Daily Admin AI Request Quota</Label>
                <Input
                  type="number"
                  min={1}
                  value={adminQuota}
                  onChange={(e) => setAdminQuota(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Default Examination Instructions</Label>
              <Textarea
                rows={3}
                value={defaultInstructions}
                onChange={(e) => setDefaultInstructions(e.target.value)}
              />
            </div>

            <Button type="submit" variant="violet" disabled={saving}>
              <Save className="size-4" />
              {saving ? "Saving..." : "Save Settings"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Contact Form Messages Inbox */}
      <Card>
        <CardHeader>
          <CardTitle>Public Contact Inquiries ({contacts.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {contacts.length === 0 ? (
            <p className="text-sm text-muted-foreground">No contact messages submitted yet.</p>
          ) : (
            contacts.map((c) => (
              <div key={c.id} className="rounded-xl border border-border p-4 text-sm space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">
                    {c.subject} — {c.name} ({c.email})
                  </span>
                  <span className="text-xs text-muted-foreground">{formatDateTime(c.created_at)}</span>
                </div>
                <p className="text-xs text-muted-foreground">{c.message}</p>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
