import { ShieldAlert } from "lucide-react";
import { requireAdmin } from "@/lib/auth/session";
import { AdminSubnav } from "@/components/admin/admin-subnav";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { formatDateTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const dynamic = "force-dynamic";

export default async function AdminAuditLogsPage() {
  await requireAdmin();
  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();

  const { data: logs } = await db
    .from("audit_logs")
    .select("*, profiles(full_name, email)")
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Security &amp; Activity Audit Logs</h1>
        <p className="text-sm text-muted-foreground">
          Immutable log of logins, account mutations, exam submissions, AI generation, and settings updates.
        </p>
      </div>

      <AdminSubnav
        items={[
          { label: "System Settings", href: "/admin/settings" },
          { label: "Email Centre", href: "/admin/email-centre" },
          { label: "Audit Logs", href: "/admin/audit-logs" },
        ]}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent Audit Events ({logs?.length ?? 0})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {!logs || logs.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<ShieldAlert className="size-6" />}
                title="No audit events logged yet"
                description="Platform actions will automatically record actor, role, IP, and timestamp here."
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Timestamp</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Entity</TableHead>
                  <TableHead>IP</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((log) => {
                  const prof = log.profiles as unknown as {
                    full_name?: string;
                    email?: string;
                  } | null;
                  return (
                    <TableRow key={log.id}>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateTime(log.created_at)}
                      </TableCell>
                      <TableCell className="text-xs">
                        <p className="font-medium">{prof?.full_name || "System"}</p>
                        <p className="text-muted-foreground">{log.actor_role || "—"}</p>
                      </TableCell>
                      <TableCell>
                        <Badge variant="violet">{log.action}</Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {log.entity_type} {log.entity_id ? `• ${log.entity_id.slice(0, 8)}` : ""}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {log.ip_address || "—"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
