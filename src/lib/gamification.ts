import "server-only";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";

export async function recordStudentLearningActivity(
  studentId: string,
  xpEarned: number,
  badgesToCheck?: Array<{
    badgeKey: string;
    title: string;
    description: string;
    icon?: string;
    xpAwarded?: number;
  }>
) {
  if (!hasAdminSecretKey()) return;
  const admin = createAdminClient();

  const { data: student } = await admin
    .from("students")
    .select("id, streak_days, longest_streak, last_activity_date, total_xp")
    .eq("id", studentId)
    .single();

  if (!student) return;

  const today = new Date().toISOString().slice(0, 10);
  const yesterdayDate = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);

  let nextStreak = student.streak_days;
  if (student.last_activity_date === today) {
    nextStreak = Math.max(1, student.streak_days);
  } else if (student.last_activity_date === yesterdayDate) {
    nextStreak = student.streak_days + 1;
  } else {
    nextStreak = 1;
  }

  const nextLongest = Math.max(student.longest_streak, nextStreak);
  let bonusXp = 0;

  if (badgesToCheck && badgesToCheck.length > 0) {
    for (const badge of badgesToCheck) {
      const { error } = await admin.from("student_achievements").insert({
        student_id: studentId,
        badge_key: badge.badgeKey,
        title: badge.title,
        description: badge.description,
        icon: badge.icon ?? "award",
        xp_awarded: badge.xpAwarded ?? 50,
      });
      if (!error) {
        bonusXp += badge.xpAwarded ?? 50;
      }
    }
  }

  if (nextStreak >= 7) {
    const { error } = await admin.from("student_achievements").insert({
      student_id: studentId,
      badge_key: "streak_7",
      title: "7-Day Focus Streak",
      description: "Practiced or completed learning activities for 7 consecutive days.",
      icon: "flame",
      xp_awarded: 150,
    });
    if (!error) bonusXp += 150;
  }

  await admin
    .from("students")
    .update({
      streak_days: nextStreak,
      longest_streak: nextLongest,
      last_activity_date: today,
      total_xp: student.total_xp + Math.max(0, xpEarned) + bonusXp,
    })
    .eq("id", studentId);
}
