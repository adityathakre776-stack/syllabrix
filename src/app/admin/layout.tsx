import type { ReactNode } from "react";
import { requireAdmin } from "@/lib/auth/session";
import { AppShell, type NavItem } from "@/components/shell/app-shell";

export const dynamic = "force-dynamic";

const ADMIN_NAV: NavItem[] = [
  { label: "Dashboard", href: "/admin/dashboard", icon: "dashboard" },
  { label: "Students", href: "/admin/students", icon: "students" },
  { label: "Courses", href: "/admin/courses", icon: "courses" },
  { label: "Papers & Bank", href: "/admin/paper-builder", icon: "paper_builder" },
  { label: "Examinations", href: "/admin/examinations", icon: "examinations" },
  { label: "Assignments", href: "/admin/assignments", icon: "assignments" },
  { label: "Results", href: "/admin/results", icon: "results" },
  { label: "Settings", href: "/admin/settings", icon: "settings" },
];

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const ctx = await requireAdmin();

  return (
    <AppShell
      role="admin"
      user={{
        fullName: ctx.fullName,
        email: ctx.email,
        avatarUrl: ctx.avatarUrl,
        subtitle: "Super Admin",
      }}
      navItems={ADMIN_NAV}
    >
      {children}
    </AppShell>
  );
}
