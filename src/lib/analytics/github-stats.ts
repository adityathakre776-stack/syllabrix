import type {
  CourseBreakdownItem,
  DailyActivityPoint,
  GithubActivitySummary,
} from "@/components/analytics/github-activity-heatmap";

export interface AttemptStatInput {
  submitted_at: string | null;
  started_at: string | null;
  created_at?: string | null;
  status: string;
  correct_count: number | null;
  incorrect_count: number | null;
  time_taken_seconds: number | null;
  percentage: number | null;
  courseLabel?: string | null;
}

export interface SubmissionStatInput {
  submitted_at: string | null;
}

function toUtcDateKey(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

/**
 * Aggregate real Supabase attempts, MCQ counts, time spent, and assignment
 * submissions into a deterministic GitHub-style contribution timeline.
 */
export function buildGithubActivityStats(params: {
  attempts: AttemptStatInput[];
  submissions: SubmissionStatInput[];
  days?: number;
  todayIso?: string;
}): {
  todayIso: string;
  activity: DailyActivityPoint[];
  summary: GithubActivitySummary;
} {
  const days = params.days ?? 182;
  const todayIso = params.todayIso ?? new Date().toISOString().slice(0, 10);

  const dayMap = new Map<string, DailyActivityPoint>();
  const ensureDay = (date: string) => {
    let row = dayMap.get(date);
    if (!row) {
      row = {
        date,
        tests: 0,
        mcqsSolved: 0,
        correctMcqs: 0,
        assignments: 0,
        minutesSpent: 0,
      };
      dayMap.set(date, row);
    }
    return row;
  };

  let totalTests = 0;
  let totalCorrect = 0;
  let totalIncorrect = 0;
  let totalSeconds = 0;
  let scoreSum = 0;
  let scoredCount = 0;

  for (const att of params.attempts) {
    if (att.status === "in_progress") continue;
    totalTests += 1;
    const c = Math.max(0, Number(att.correct_count ?? 0));
    const inc = Math.max(0, Number(att.incorrect_count ?? 0));
    const secs = Math.max(0, Number(att.time_taken_seconds ?? 0));
    totalCorrect += c;
    totalIncorrect += inc;
    totalSeconds += secs;

    if (att.percentage !== null && att.percentage !== undefined) {
      scoreSum += Number(att.percentage);
      scoredCount += 1;
    }

    const key =
      toUtcDateKey(att.submitted_at) ||
      toUtcDateKey(att.started_at) ||
      toUtcDateKey(att.created_at);
    if (key) {
      const point = ensureDay(key);
      point.tests += 1;
      point.mcqsSolved += c + inc;
      point.correctMcqs += c;
      point.minutesSpent += Math.round(secs / 60);
    }
  }

  for (const sub of params.submissions) {
    const key = toUtcDateKey(sub.submitted_at);
    if (key) {
      const point = ensureDay(key);
      point.assignments += 1;
    }
  }

  const endDate = new Date(`${todayIso}T00:00:00.000Z`);
  const activity: DailyActivityPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(endDate.getTime() - i * 86_400_000);
    const key = d.toISOString().slice(0, 10);
    activity.push(
      dayMap.get(key) ?? {
        date: key,
        tests: 0,
        mcqsSolved: 0,
        correctMcqs: 0,
        assignments: 0,
        minutesSpent: 0,
      }
    );
  }

  // Compute streaks over contiguous active days ending today/yesterday
  const activeDates = new Set(
    activity
      .filter((a) => a.tests > 0 || a.mcqsSolved > 0 || a.assignments > 0)
      .map((a) => a.date)
  );

  let longestStreak = 0;
  let running = 0;
  for (const pt of activity) {
    if (activeDates.has(pt.date)) {
      running += 1;
      if (running > longestStreak) longestStreak = running;
    } else {
      running = 0;
    }
  }

  let currentStreak = 0;
  const yesterdayIso = new Date(endDate.getTime() - 86_400_000)
    .toISOString()
    .slice(0, 10);
  let cursorOffset = activeDates.has(todayIso)
    ? 0
    : activeDates.has(yesterdayIso)
      ? 1
      : -1;

  if (cursorOffset >= 0) {
    while (cursorOffset < days) {
      const key = new Date(endDate.getTime() - cursorOffset * 86_400_000)
        .toISOString()
        .slice(0, 10);
      if (!activeDates.has(key)) break;
      currentStreak += 1;
      cursorOffset += 1;
    }
  }

  return {
    todayIso,
    activity,
    summary: {
      totalTests,
      totalMcqsSolved: totalCorrect + totalIncorrect,
      correctMcqs: totalCorrect,
      incorrectMcqs: totalIncorrect,
      totalMinutesSpent: Math.round(totalSeconds / 60),
      activeDays: activeDates.size,
      currentStreak,
      longestStreak,
      avgScorePercentage:
        scoredCount > 0 ? Math.round((scoreSum / scoredCount) * 10) / 10 : 0,
    },
  };
}

/** Group completed attempt metrics (tests, MCQs, accuracy, minutes) by course label. */
export function computeCourseBreakdown(attempts: AttemptStatInput[]): CourseBreakdownItem[] {
  const grouped = new Map<
    string,
    { tests: number; correct: number; incorrect: number; seconds: number }
  >();

  for (const att of attempts) {
    if (att.status === "in_progress") continue;
    const label = att.courseLabel || "General";
    const entry = grouped.get(label) ?? { tests: 0, correct: 0, incorrect: 0, seconds: 0 };
    entry.tests += 1;
    entry.correct += Math.max(0, Number(att.correct_count ?? 0));
    entry.incorrect += Math.max(0, Number(att.incorrect_count ?? 0));
    entry.seconds += Math.max(0, Number(att.time_taken_seconds ?? 0));
    grouped.set(label, entry);
  }

  return Array.from(grouped.entries()).map(([label, v]) => {
    const mcqsSolved = v.correct + v.incorrect;
    return {
      label,
      tests: v.tests,
      mcqsSolved,
      accuracy: mcqsSolved > 0 ? Math.round((v.correct / mcqsSolved) * 100) : 0,
      minutesSpent: Math.round(v.seconds / 60),
    };
  });
}
