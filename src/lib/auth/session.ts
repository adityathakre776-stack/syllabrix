import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";

export interface AuthContext {
  userId: string;
  email: string;
  role: "admin" | "student";
  fullName: string;
  avatarUrl: string | null;
  mustChangePassword: boolean;
  isActive: boolean;
  student: {
    id: string;
    student_id_code: string;
    username: string;
    enrollment_number: string | null;
    branch: string | null;
    semester: string | null;
    batch: string | null;
    streak_days: number;
    longest_streak: number;
    total_xp: number;
  } | null;
}

export const getAuthContext = cache(async (): Promise<AuthContext | null> => {
  const supabase = await createClient();

  let userId: string | undefined;
  try {
    const { data: claimsData } = await supabase.auth.getClaims();
    userId = claimsData?.claims?.sub;
  } catch {
    userId = undefined;
  }

  if (!userId) {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) {
      return null;
    }
    userId = user.id;
  }

  const client = hasAdminSecretKey() ? createAdminClient() : supabase;

  const { data: profile } = await client
    .from("profiles")
    .select(
      "id, email, full_name, role, avatar_url, is_active, must_change_password, students(id, student_id_code, username, enrollment_number, branch, semester, batch, streak_days, longest_streak, total_xp, is_active, deleted_at)"
    )
    .eq("id", userId)
    .single();

  if (!profile || !profile.is_active) {
    return null;
  }

  let student: AuthContext["student"] = null;
  if (profile.role === "student") {
    const rawStudents = (profile as unknown as {
      students?:
        | Array<{
            id: string;
            student_id_code: string;
            username: string;
            enrollment_number: string | null;
            branch: string | null;
            semester: string | null;
            batch: string | null;
            streak_days: number;
            longest_streak: number;
            total_xp: number;
            is_active: boolean;
            deleted_at: string | null;
          }>
        | {
            id: string;
            student_id_code: string;
            username: string;
            enrollment_number: string | null;
            branch: string | null;
            semester: string | null;
            batch: string | null;
            streak_days: number;
            longest_streak: number;
            total_xp: number;
            is_active: boolean;
            deleted_at: string | null;
          }
        | null;
    }).students;

    const studentRow = Array.isArray(rawStudents) ? rawStudents[0] : rawStudents;

    if (!studentRow || !studentRow.is_active || studentRow.deleted_at) {
      return null;
    }

    student = {
      id: studentRow.id,
      student_id_code: studentRow.student_id_code,
      username: studentRow.username,
      enrollment_number: studentRow.enrollment_number,
      branch: studentRow.branch,
      semester: studentRow.semester,
      batch: studentRow.batch,
      streak_days: studentRow.streak_days,
      longest_streak: studentRow.longest_streak,
      total_xp: studentRow.total_xp,
    };
  }

  return {
    userId: profile.id,
    email: profile.email,
    role: profile.role as "admin" | "student",
    fullName: profile.full_name,
    avatarUrl: profile.avatar_url,
    mustChangePassword: profile.must_change_password,
    isActive: profile.is_active,
    student,
  };
});

export async function requireUser(options?: { allowPasswordChangePage?: boolean }): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) {
    redirect("/login");
  }
  if (ctx.mustChangePassword && !options?.allowPasswordChangePage) {
    redirect("/change-password");
  }
  return ctx;
}

export async function requireAdmin(): Promise<AuthContext> {
  const ctx = await requireUser();
  if (ctx.role !== "admin") {
    redirect("/student/dashboard");
  }
  return ctx;
}

export async function requireStudent(): Promise<AuthContext & { student: NonNullable<AuthContext["student"]> }> {
  const ctx = await requireUser();
  if (ctx.role !== "student") {
    redirect("/admin/dashboard");
  }
  if (!ctx.student) {
    redirect("/login?error=student_profile_missing");
  }
  return ctx as AuthContext & { student: NonNullable<AuthContext["student"]> };
}

/**
 * Helper for API Route Handlers (returns JSON errors instead of Next.js redirect).
 */
export type StudentAuthContext = AuthContext & {
  student: NonNullable<AuthContext["student"]>;
};

export async function getApiAuthContext(
  requiredRole: "student"
): Promise<
  | { ok: true; ctx: StudentAuthContext }
  | { ok: false; status: number; error: string }
>;
export async function getApiAuthContext(
  requiredRole?: "admin"
): Promise<
  | { ok: true; ctx: AuthContext }
  | { ok: false; status: number; error: string }
>;
export async function getApiAuthContext(
  requiredRole?: "admin" | "student"
): Promise<
  | { ok: true; ctx: AuthContext }
  | { ok: false; status: number; error: string }
> {
  const ctx = await getAuthContext();
  if (!ctx) {
    return { ok: false, status: 401, error: "Unauthorized. Please sign in." };
  }
  if (requiredRole && ctx.role !== requiredRole) {
    return { ok: false, status: 403, error: "Forbidden. Insufficient permissions." };
  }
  if (requiredRole === "student" && !ctx.student) {
    return { ok: false, status: 403, error: "Active student profile not found." };
  }
  return { ok: true, ctx };
}
