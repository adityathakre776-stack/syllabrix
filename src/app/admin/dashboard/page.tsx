import { getAdminDashboardData } from "@/lib/analytics/admin-dashboard-data";
import { LiveAdminDashboard } from "@/components/admin/live-admin-dashboard";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const initialData = await getAdminDashboardData();
  return <LiveAdminDashboard initialData={initialData} />;
}
