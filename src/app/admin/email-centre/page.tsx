"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AdminSubnav } from "@/components/admin/admin-subnav";
import { AlertCircle, Mail, RefreshCw, Send } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

export default function AdminEmailCentrePage() {
  const [smtpStatus, setSmtpStatus] = useState<{
    configured: boolean;
    host: string | null;
    fromEmail: string;
  } | null>(null);
  const [logs, setLogs] = useState<
    Array<{
      id: string;
      recipient_email: string;
      subject: string;
      event_type: string;
      status: string;
      attempts: number;
      error_message: string | null;
      created_at: string;
    }>
  >([]);
  const [templates, setTemplates] = useState<
    Array<{
      id: string;
      template_key: string;
      name: string;
      subject: string;
      body_html: string;
      variables: string[];
      is_active: boolean;
    }>
  >([]);
  const [students, setStudents] = useState<
    Array<{ id: string; student_id_code: string; profiles: { email: string; full_name: string } }>
  >([]);
  const [courses, setCourses] = useState<Array<{ id: string; code: string; title: string }>>([]);

  const [mode, setMode] = useState<"individual" | "selected" | "course" | "broadcast">("broadcast");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [courseId, setCourseId] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  async function load() {
    const res = await fetch("/api/admin/email", { cache: "no-store" });
    if (!res.ok) return;
    const d = await res.json();
    setSmtpStatus(d.smtpStatus ?? null);
    setLogs(d.logs ?? []);
    setTemplates(d.templates ?? []);
    setStudents(d.students ?? []);
    const cl = d.courses ?? [];
    setCourses(cl);
    if (cl.length > 0 && !courseId) setCourseId(cl[0].id);
  }

  useEffect(() => {
    let active = true;
    fetch("/api/admin/email", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (!active || !d) return;
        setSmtpStatus(d.smtpStatus ?? null);
        setLogs(d.logs ?? []);
        setTemplates(d.templates ?? []);
        setStudents(d.students ?? []);
        const cl = d.courses ?? [];
        setCourses(cl);
        if (cl.length > 0) setCourseId((prev) => prev || cl[0].id);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    try {
      const res = await fetch("/api/admin/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          recipientEmails:
            mode === "individual"
              ? recipientEmail
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean)
              : undefined,
          studentIds: mode === "selected" ? selectedStudentIds : undefined,
          courseId: mode === "course" ? courseId : undefined,
          subject,
          message,
          alsoNotifyInApp: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Dispatch failed.");
        return;
      }
      toast.success(
        `Processed ${data.total} messages (${data.sent} sent, ${data.failed} failed/queued).`
      );
      setSubject("");
      setMessage("");
      load();
    } finally {
      setSending(false);
    }
  }

  async function retryLog(emailLogId: string) {
    const res = await fetch("/api/admin/email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "retry", emailLogId }),
    });
    const d = await res.json();
    if (d.ok) toast.success("Email delivered!");
    else toast.error(d.result?.error || "Retry failed.");
    load();
  }

  async function retryAllFailed() {
    const res = await fetch("/api/admin/email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "retry_all_failed" }),
    });
    const d = await res.json();
    toast.info(`Retried ${d.retried ?? 0} failed emails (${d.sent ?? 0} sent).`);
    load();
  }

  async function saveTemplate(tpl: (typeof templates)[number]) {
    const res = await fetch("/api/admin/email", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: tpl.id,
        subject: tpl.subject,
        bodyHtml: tpl.body_html,
        isActive: tpl.is_active,
      }),
    });
    if (res.ok) toast.success(`Saved template "${tpl.name}".`);
    else toast.error("Failed to save template.");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Mail className="size-6 text-indigo-600" />
            Email &amp; Communication Centre
          </h1>
          <p className="text-sm text-muted-foreground">
            Send targeted or bulk announcements, inspect SMTP delivery logs, retry failures, and edit templates.
          </p>
        </div>
        {smtpStatus ? (
          <Badge variant={smtpStatus.configured ? "success" : "warning"}>
            {smtpStatus.configured
              ? `SMTP Active (${smtpStatus.host})`
              : "SMTP Not Configured — Queue/Logs Active"}
          </Badge>
        ) : null}
      </div>

      <AdminSubnav
        items={[
          { label: "System Settings", href: "/admin/settings" },
          { label: "Email Centre", href: "/admin/email-centre" },
          { label: "Audit Logs", href: "/admin/audit-logs" },
        ]}
      />

      {smtpStatus && !smtpStatus.configured ? (
        <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <AlertCircle className="size-4 shrink-0 mt-0.5" />
          <p>
            Configure <code className="font-mono">SMTP_HOST</code>,{" "}
            <code className="font-mono">SMTP_PORT</code>,{" "}
            <code className="font-mono">SMTP_USER</code>, and{" "}
            <code className="font-mono">SMTP_PASS</code> in server environment variables to send live emails. Queued messages remain recorded below for retry.
          </p>
        </div>
      ) : null}

      <Tabs defaultValue="compose">
        <TabsList>
          <TabsTrigger value="compose">Compose &amp; Broadcast</TabsTrigger>
          <TabsTrigger value="logs">Delivery Logs ({logs.length})</TabsTrigger>
          <TabsTrigger value="templates">Email Templates ({templates.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="compose">
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle>Dispatch Email &amp; In-App Alert</CardTitle>
              <CardDescription>
                Deliver directly to an individual, selected students, an enrolled course, or all active learners.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSend} className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Audience Mode</Label>
                  <Select value={mode} onValueChange={(v) => setMode(v as typeof mode)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="broadcast">All Active Students (Bulk Announcement)</SelectItem>
                      <SelectItem value="course">Enrolled Students in a Course</SelectItem>
                      <SelectItem value="selected">Selected Students</SelectItem>
                      <SelectItem value="individual">Individual Email Address(es)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {mode === "individual" ? (
                  <div className="space-y-1.5">
                    <Label>Recipient Email(s) (comma-separated)</Label>
                    <Input
                      required
                      value={recipientEmail}
                      onChange={(e) => setRecipientEmail(e.target.value)}
                      placeholder="student@university.edu"
                    />
                  </div>
                ) : mode === "course" ? (
                  <div className="space-y-1.5">
                    <Label>Course</Label>
                    <Select value={courseId} onValueChange={setCourseId}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {courses.map((c) => (
                          <SelectItem key={c.id} value={c.id}>{c.code} — {c.title}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : mode === "selected" ? (
                  <div className="space-y-1.5">
                    <Label>Select Students ({selectedStudentIds.length})</Label>
                    <div className="max-h-40 overflow-y-auto rounded-xl border border-border p-3 space-y-2">
                      {students.map((st) => (
                        <label key={st.id} className="flex items-center gap-2 text-xs cursor-pointer">
                          <Checkbox
                            checked={selectedStudentIds.includes(st.id)}
                            onCheckedChange={(v) =>
                              setSelectedStudentIds((prev) =>
                                v ? [...prev, st.id] : prev.filter((id) => id !== st.id)
                              )
                            }
                          />
                          <span>
                            {st.profiles.full_name} ({st.profiles.email})
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="space-y-1.5">
                  <Label>Subject *</Label>
                  <Input
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Important Examination Schedule Update"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Message *</Label>
                  <Textarea
                    required
                    rows={5}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Write your announcement..."
                  />
                </div>
                <Button type="submit" variant="violet" disabled={sending}>
                  <Send className="size-4" />
                  {sending ? "Sending..." : "Queue & Send"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="logs" className="space-y-3">
          <div className="flex justify-end">
            <Button variant="outline" size="sm" onClick={retryAllFailed}>
              <RefreshCw className="size-3.5" />
              Retry Failed Emails
            </Button>
          </div>
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Recipient</TableHead>
                    <TableHead>Subject</TableHead>
                    <TableHead>Event</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Time</TableHead>
                    <TableHead className="text-right">Retry</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="text-xs">{l.recipient_email}</TableCell>
                      <TableCell>
                        <p className="text-xs font-medium">{l.subject}</p>
                        {l.error_message ? (
                          <p className="text-[11px] text-red-600 line-clamp-1">{l.error_message}</p>
                        ) : null}
                      </TableCell>
                      <TableCell><Badge variant="outline">{l.event_type}</Badge></TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            l.status === "sent"
                              ? "success"
                              : l.status === "failed"
                                ? "destructive"
                                : "warning"
                          }
                        >
                          {l.status} ({l.attempts})
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateTime(l.created_at)}
                      </TableCell>
                      <TableCell className="text-right">
                        {l.status !== "sent" ? (
                          <Button size="sm" variant="ghost" onClick={() => retryLog(l.id)}>
                            <RefreshCw className="size-3.5" />
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="templates" className="space-y-4">
          {templates.map((tpl, idx) => (
            <Card key={tpl.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">{tpl.name}</CardTitle>
                  <Badge variant="violet">{tpl.template_key}</Badge>
                </div>
                <CardDescription className="text-xs">
                  Variables: {tpl.variables.map((v) => `{{${v}}}`).join(", ")}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Input
                  value={tpl.subject}
                  onChange={(e) =>
                    setTemplates((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, subject: e.target.value } : item
                      )
                    )
                  }
                />
                <Textarea
                  rows={4}
                  className="font-mono text-xs"
                  value={tpl.body_html}
                  onChange={(e) =>
                    setTemplates((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, body_html: e.target.value } : item
                      )
                    )
                  }
                />
                <Button size="sm" variant="violet" onClick={() => saveTemplate(tpl)}>
                  Save Template
                </Button>
              </CardContent>
            </Card>
          ))}
        </TabsContent>
      </Tabs>
    </div>
  );
}
