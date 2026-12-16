import type { ReactNode } from "react";
import { requireStudent } from "@/lib/auth/session";
import { AppShell, type NavItem } from "@/components/shell/app-shell";

export const dynamic = "force-dynamic";

const STUDENT_NAV: NavItem[] = [
  { label: "Dashboard", href: "/student/dashboard", icon: "dashboard" },
  { label: "Examinations", href: "/student/examinations", icon: "examinations" },
  { label: "Assignments", href: "/student/assignments", icon: "assignments" },
  { label: "Code Lab", href: "/student/compiler", icon: "compiler", badge: "Live" },
  { label: "AI Tutor", href: "/student/ai-assistant", icon: "ai_assistant" },
  { label: "Results", href: "/student/results", icon: "results" },
  { label: "Profile", href: "/student/profile", icon: "profile" },
];

export default async function StudentLayout({ children }: { children: ReactNode }) {
  const ctx = await requireStudent();

  return (
    <AppShell
      role="student"
      user={{
        fullName: ctx.fullName,
        email: ctx.email,
        avatarUrl: ctx.avatarUrl,
        subtitle: `${ctx.student.student_id_code}${ctx.student.batch ? ` • ${ctx.student.batch}` : ""}`,
      }}
      navItems={STUDENT_NAV}
    >
      {children}
    </AppShell>
  );
}
