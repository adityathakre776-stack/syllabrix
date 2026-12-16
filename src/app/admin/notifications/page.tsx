"use client";

import { useEffect, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export default function AdminNotificationsPage() {
  const [items, setItems] = useState<
    Array<{
      id: string;
      title: string;
      message: string;
      category: string;
      is_read: boolean;
      created_at: string;
    }>
  >([]);

  async function load() {
    const res = await fetch("/api/notifications", { cache: "no-store" });
    if (res.ok) setItems((await res.json()).notifications ?? []);
  }

  useEffect(() => {
    let active = true;
    fetch("/api/notifications", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (active && d) setItems(d.notifications ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Admin Notifications</h1>
          <p className="text-sm text-muted-foreground">System alerts and platform notices.</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={async () => {
            await fetch("/api/notifications", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ markAll: true }),
            });
            load();
          }}
        >
          <CheckCheck className="size-4" />
          Mark all read
        </Button>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<Bell className="size-6" />}
          title="All caught up"
          description="System alerts will appear here when triggered."
        />
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <Card key={n.id}>
              <CardContent className="p-4 flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant="violet">{n.category}</Badge>
                    <span className="font-semibold text-sm">{n.title}</span>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{n.message}</p>
                </div>
                <span className="text-xs text-muted-foreground shrink-0">
                  {formatDateTime(n.created_at)}
                </span>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
