"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Clock,
  Flame,
  Target,
  Trophy,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export interface DailyActivityPoint {
  date: string;
  tests: number;
  mcqsSolved: number;
  correctMcqs: number;
  assignments: number;
  minutesSpent: number;
}

export interface GithubActivitySummary {
  totalTests: number;
  totalMcqsSolved: number;
  correctMcqs: number;
  incorrectMcqs: number;
  totalMinutesSpent: number;
  activeDays: number;
  currentStreak: number;
  longestStreak: number;
  avgScorePercentage: number;
}

export interface CourseBreakdownItem {
  label: string;
  tests: number;
  mcqsSolved: number;
  accuracy: number;
  minutesSpent: number;
}

interface GithubActivityHeatmapProps {
  title: string;
  subtitle: string;
  activity: DailyActivityPoint[];
  summary: GithubActivitySummary;
  courseBreakdown?: CourseBreakdownItem[];
}

function formatDurationMinutes(totalMinutes: number): string {
  if (!totalMinutes || totalMinutes <= 0) return "0m";
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return `${mins}m`;
  return mins === 0 ? `${hours}h` : `${hours}h ${mins}m`;
}

function formatIsoDisplay(dateIso: string): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  if (!y || !m || !d) return dateIso;
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  return `${months[m - 1] ?? ""} ${d}, ${y}`;
}

function getContributionLevel(point: DailyActivityPoint): 0 | 1 | 2 | 3 | 4 {
  const weight = point.mcqsSolved + point.tests * 5 + point.assignments * 4;
  if (weight <= 0) return 0;
  if (weight <= 5) return 1;
  if (weight <= 15) return 2;
  if (weight <= 35) return 3;
  return 4;
}

const LEVEL_CLASSES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: "bg-slate-200/75 dark:bg-slate-800/80 border-slate-300/40 dark:border-slate-700/50",
  1: "bg-emerald-200 dark:bg-emerald-950/90 border-emerald-300/60 dark:border-emerald-800/70",
  2: "bg-emerald-400 dark:bg-emerald-700/90 border-emerald-500/50 dark:border-emerald-600/70",
  3: "bg-emerald-500 dark:bg-emerald-500 border-emerald-600/40 dark:border-emerald-400/60",
  4: "bg-emerald-600 dark:bg-emerald-400 border-emerald-700/50 dark:border-emerald-300/70 shadow-[0_0_8px_rgba(16,185,129,0.45)]",
};

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function GithubActivityHeatmap({
  title,
  subtitle,
  activity,
  summary,
  courseBreakdown = [],
}: GithubActivityHeatmapProps) {
  const [hovered, setHovered] = useState<DailyActivityPoint | null>(null);

  const accuracyPct =
    summary.totalMcqsSolved > 0
      ? Math.round((summary.correctMcqs / summary.totalMcqsSolved) * 100)
      : 0;

  // Group chronological days into Sunday-Saturday week columns just like GitHub
  const { weeks, monthLabels } = useMemo(() => {
    if (activity.length === 0) {
      return { weeks: [] as Array<Array<DailyActivityPoint | null>>, monthLabels: [] as Array<{ col: number; label: string }> };
    }

    const firstDate = new Date(`${activity[0].date}T00:00:00.000Z`);
    const leadingBlanks = firstDate.getUTCDay(); // 0 = Sun
    const padded: Array<DailyActivityPoint | null> = [
      ...Array.from({ length: leadingBlanks }, () => null),
      ...activity,
    ];

    const cols: Array<Array<DailyActivityPoint | null>> = [];
    for (let i = 0; i < padded.length; i += 7) {
      const slice = padded.slice(i, i + 7);
      while (slice.length < 7) slice.push(null);
      cols.push(slice);
    }

    const labels: Array<{ col: number; label: string }> = [];
    let lastMonth = -1;
    cols.forEach((col, colIdx) => {
      const firstReal = col.find(Boolean);
      if (!firstReal) return;
      const month = Number(firstReal.date.slice(5, 7)) - 1;
      if (month !== lastMonth) {
        labels.push({ col: colIdx, label: MONTH_SHORT[month] ?? "" });
        lastMonth = month;
      }
    });

    return { weeks: cols, monthLabels: labels };
  }, [activity]);

  const totalContributions = activity.reduce(
    (sum, d) => sum + d.tests + d.mcqsSolved + d.assignments,
    0
  );

  const activeInspect = hovered ?? activity[activity.length - 1] ?? null;

  return (
    <Card className="syllabrix-fade-up overflow-hidden">
      <CardHeader className="border-b border-border/60 bg-secondary/20 pb-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <Activity className="size-5 text-emerald-600 dark:text-emerald-400" />
              {title}
            </CardTitle>
            <CardDescription>{subtitle}</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="violet" className="gap-1">
              <Flame className="size-3.5 text-amber-400" />
              {summary.currentStreak}d Current Streak
            </Badge>
            <Badge variant="secondary" className="gap-1">
              <Trophy className="size-3.5 text-emerald-600" />
              Best: {summary.longestStreak}d
            </Badge>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-5 p-5 sm:p-6">
        {/* Top GitHub-style Tracker Stats */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-background/70 p-3.5 transition-colors hover:border-indigo-300 dark:hover:border-indigo-500/40">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Tests Completed</span>
              <Target className="size-4 text-indigo-500" />
            </div>
            <p className="mt-1.5 text-2xl font-bold">{summary.totalTests}</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Avg score {summary.avgScorePercentage}%
            </p>
          </div>

          <div className="rounded-xl border border-border bg-background/70 p-3.5 transition-colors hover:border-emerald-300 dark:hover:border-emerald-500/40">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>MCQs / Qs Solved</span>
              <CheckCircle2 className="size-4 text-emerald-500" />
            </div>
            <p className="mt-1.5 text-2xl font-bold">{summary.totalMcqsSolved}</p>
            <p className="mt-0.5 text-[11px] text-emerald-600 dark:text-emerald-400">
              {summary.correctMcqs} right • {summary.incorrectMcqs} wrong ({accuracyPct}%)
            </p>
          </div>

          <div className="rounded-xl border border-border bg-background/70 p-3.5 transition-colors hover:border-blue-300 dark:hover:border-blue-500/40">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Active Test Time</span>
              <Clock className="size-4 text-blue-600" />
            </div>
            <p className="mt-1.5 text-2xl font-bold">
              {formatDurationMinutes(summary.totalMinutesSpent)}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Tracked across {summary.activeDays} active day(s)
            </p>
          </div>

          <div className="rounded-xl border border-border bg-background/70 p-3.5 transition-colors hover:border-violet-300 dark:hover:border-violet-500/40">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>MCQ Accuracy</span>
              <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                {accuracyPct}%
              </span>
            </div>
            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(0, accuracyPct))}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">
              {totalContributions} total activity units
            </p>
          </div>
        </div>

        {/* GitHub Contribution Grid */}
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-foreground">
              {totalContributions} solves &amp; submissions in the last {activity.length} days
            </span>
            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span>Less</span>
              {([0, 1, 2, 3, 4] as const).map((lvl) => (
                <span
                  key={lvl}
                  className={cn("inline-block size-3 rounded-[3px] border", LEVEL_CLASSES[lvl])}
                />
              ))}
              <span>More</span>
            </div>
          </div>

          <div className="overflow-x-auto pb-1">
            <div className="inline-block min-w-full">
              {/* Month markers */}
              <div className="mb-1.5 flex pl-7 text-[10px] font-medium text-muted-foreground">
                {weeks.map((_, colIdx) => {
                  const found = monthLabels.find((m) => m.col === colIdx);
                  return (
                    <div key={colIdx} className="w-[14px] shrink-0 mr-[3px]">
                      {found ? found.label : ""}
                    </div>
                  );
                })}
              </div>

              <div className="flex">
                {/* Weekday axis */}
                <div className="mr-2 flex flex-col justify-between py-0.5 text-[10px] text-muted-foreground">
                  <span className="h-[14px]" />
                  <span className="h-[14px] leading-[14px]">Mon</span>
                  <span className="h-[14px]" />
                  <span className="h-[14px] leading-[14px]">Wed</span>
                  <span className="h-[14px]" />
                  <span className="h-[14px] leading-[14px]">Fri</span>
                  <span className="h-[14px]" />
                </div>

                {/* Week columns */}
                <div className="flex gap-[3px]">
                  {weeks.map((week, wIdx) => (
                    <div key={wIdx} className="flex flex-col gap-[3px]">
                      {week.map((day, dIdx) => {
                        if (!day) {
                          return <div key={dIdx} className="size-[14px]" />;
                        }
                        const lvl = getContributionLevel(day);
                        const isHovered = hovered?.date === day.date;
                        return (
                          <button
                            key={day.date}
                            type="button"
                            onMouseEnter={() => setHovered(day)}
                            onFocus={() => setHovered(day)}
                            aria-label={`${day.date}: ${day.tests} tests, ${day.mcqsSolved} MCQs`}
                            className={cn(
                              "size-[14px] rounded-[3px] border transition-transform duration-100",
                              LEVEL_CLASSES[lvl],
                              isHovered && "scale-125 ring-2 ring-indigo-500 z-10"
                            )}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Live Day Inspection Strip */}
          {activeInspect ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">
                {formatIsoDisplay(activeInspect.date)}
              </span>
              <span>
                <strong className="text-foreground">{activeInspect.tests}</strong> test(s) •{" "}
                <strong className="text-foreground">{activeInspect.mcqsSolved}</strong> MCQs solved •{" "}
                <strong className="text-foreground">{activeInspect.assignments}</strong> assignment(s) •{" "}
                <strong className="text-foreground">
                  {formatDurationMinutes(activeInspect.minutesSpent)}
                </strong>{" "}
                active time
              </span>
            </div>
          ) : null}
        </div>

        {/* Optional Course Accuracy & Time Breakdown */}
        {courseBreakdown.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {courseBreakdown.map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-border bg-background/60 p-3.5"
              >
                <div className="flex items-center justify-between">
                  <Badge variant="violet">{item.label}</Badge>
                  <span className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    {item.accuracy}% acc
                  </span>
                </div>
                <div className="mt-2.5 flex items-center justify-between text-xs text-muted-foreground">
                  <span>{item.tests} test(s) • {item.mcqsSolved} Qs</span>
                  <span>{formatDurationMinutes(item.minutesSpent)}</span>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
