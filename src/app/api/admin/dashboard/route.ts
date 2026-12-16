import { NextResponse } from "next/server";
import { getApiAuthContext } from "@/lib/auth/session";
import { getAdminDashboardData } from "@/lib/analytics/admin-dashboard-data";

export async function GET() {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const payload = await getAdminDashboardData();
  return NextResponse.json(payload);
}
