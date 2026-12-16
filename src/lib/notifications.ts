import "server-only";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";

export type NotificationCategory =
  | "system"
  | "course"
  | "assignment"
  | "examination"
  | "result"
  | "announcement";

export async function createNotification(params: {
  userId: string;
  title: string;
  message: string;
  category?: NotificationCategory;
  link?: string;
}) {
  if (!hasAdminSecretKey()) return;
  const admin = createAdminClient();
  await admin.from("notifications").insert({
    user_id: params.userId,
    title: params.title,
    message: params.message,
    category: params.category ?? "system",
    link: params.link ?? null,
  });
}

export async function createBulkNotifications(
  userIds: string[],
  payload: {
    title: string;
    message: string;
    category?: NotificationCategory;
    link?: string;
  }
) {
  if (!hasAdminSecretKey() || userIds.length === 0) return;
  const uniqueIds = Array.from(new Set(userIds));
  const admin = createAdminClient();
  await admin.from("notifications").insert(
    uniqueIds.map((userId) => ({
      user_id: userId,
      title: payload.title,
      message: payload.message,
      category: payload.category ?? "system",
      link: payload.link ?? null,
    }))
  );
}
