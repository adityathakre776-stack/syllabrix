"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { Award, CheckCircle2, PieChart as PieIcon, Target, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export interface PieSliceItem {
  name: string;
  value: number;
  color: string;
}

export function RadialProgressRing({
  percentage,
  label,
  sublabel,
  size = 112,
  strokeWidth = 10,
  strokeColor = "#6366f1",
}: {
  percentage: number;
  label: string;
  sublabel?: string;
  size?: number;
  strokeWidth?: number;
  strokeColor?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percentage)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90 transform">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-secondary/90"
          />
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: offset }}
            transition={{ duration: 0.9, ease: "easeOut" }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-lg font-extrabold tracking-tight">{clamped}%</span>
        </div>
      </div>
      <div>
        <p className="text-xs font-semibold text-foreground line-clamp-1">{label}</p>
        {sublabel ? (
          <p className="text-[11px] text-muted-foreground">{sublabel}</p>
        ) : null}
      </div>
    </div>
  );
}

export function DonutChartCard({
  title,
  description,
  data,
  centerValue,
  centerLabel,
}: {
  title: string;
  description?: string;
  data: PieSliceItem[];
  centerValue: string;
  centerLabel: string;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const filtered = data.filter((d) => d.value > 0);
  const total = filtered.reduce((sum, d) => sum + d.value, 0);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
    >
      <Card className="h-full overflow-hidden border-border/80 shadow-xs">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <PieIcon className="size-4 text-indigo-600" />
            {title}
          </CardTitle>
          {description ? <CardDescription>{description}</CardDescription> : null}
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <div className="flex h-52 items-center justify-center text-xs text-muted-foreground">
              Data will appear once graded results are recorded.
            </div>
          ) : (
            <div className="grid items-center gap-4 sm:grid-cols-12">
              <div className="relative h-56 sm:col-span-7">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={filtered}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={82}
                      paddingAngle={4}
                      cornerRadius={8}
                      stroke="none"
                      isAnimationActive={true}
                      onMouseEnter={(_, idx) => setActiveIndex(idx)}
                      onMouseLeave={() => setActiveIndex(null)}
                    >
                      {filtered.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={entry.color}
                          opacity={activeIndex === null || activeIndex === idx ? 1 : 0.45}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "rgba(15, 23, 42, 0.94)",
                        border: "1px solid rgba(99, 102, 241, 0.35)",
                        borderRadius: "12px",
                        color: "#f8fafc",
                        fontSize: "12px",
                      }}
                      itemStyle={{ color: "#f8fafc" }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-xl font-extrabold tracking-tight text-foreground">
                    {centerValue}
                  </span>
                  <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                    {centerLabel}
                  </span>
                </div>
              </div>

              <div className="space-y-2 sm:col-span-5">
                {filtered.map((item, idx) => {
                  const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
                  return (
                    <div
                      key={item.name}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onMouseLeave={() => setActiveIndex(null)}
                      className="flex items-center justify-between rounded-xl border border-border/70 bg-secondary/35 px-3 py-2 text-xs transition-colors hover:bg-secondary/70"
                    >
                      <span className="flex items-center gap-2 font-medium">
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        {item.name}
                      </span>
                      <span className="font-mono font-semibold text-muted-foreground">
                        {item.value} ({pct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}

export interface StudentAttemptSummary {
  id: string;
  percentage: number;
  passed: boolean | null;
  status: string;
  released: boolean;
  courseCode: string;
}

export function StudentOverallResultCharts({
  attempts,
}: {
  attempts: StudentAttemptSummary[];
}) {
  if (attempts.length === 0) return null;

  const releasedAttempts = attempts.filter((a) => a.released);
  const passedCount = releasedAttempts.filter((a) => a.passed === true).length;
  const failedCount = releasedAttempts.filter((a) => a.passed === false).length;
  const pendingCount = attempts.length - passedCount - failedCount;

  const avgPct =
    releasedAttempts.length > 0
      ? Math.round(
          releasedAttempts.reduce((s, a) => s + Number(a.percentage || 0), 0) /
            releasedAttempts.length
        )
      : 0;
  const bestPct =
    releasedAttempts.length > 0
      ? Math.round(Math.max(...releasedAttempts.map((a) => Number(a.percentage || 0))))
      : 0;
  const passRate =
    passedCount + failedCount > 0
      ? Math.round((passedCount / (passedCount + failedCount)) * 100)
      : 0;

  // Grade Bracket Donut
  const distinction = releasedAttempts.filter((a) => Number(a.percentage) >= 85).length;
  const proficient = releasedAttempts.filter(
    (a) => Number(a.percentage) >= 65 && Number(a.percentage) < 85
  ).length;
  const passBand = releasedAttempts.filter(
    (a) => Number(a.percentage) >= 40 && Number(a.percentage) < 65
  ).length;
  const lowBand = releasedAttempts.filter((a) => Number(a.percentage) < 40).length;

  // Course rings
  const courseMap = new Map<string, { sum: number; count: number }>();
  for (const a of releasedAttempts) {
    const code = a.courseCode || "General";
    const cur = courseMap.get(code) || { sum: 0, count: 0 };
    courseMap.set(code, { sum: cur.sum + Number(a.percentage || 0), count: cur.count + 1 });
  }
  const courseRings = Array.from(courseMap.entries()).slice(0, 4);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <DonutChartCard
            title="Overall Exam Outcomes"
            description="Pass vs. need-work & pending review"
            centerValue={`${passRate}%`}
            centerLabel="Pass Rate"
            data={[
              { name: "Passed", value: passedCount, color: "#10b981" },
              { name: "Needs Improvement", value: failedCount, color: "#f43f5e" },
              { name: "Pending Release", value: pendingCount, color: "#f59e0b" },
            ]}
          />
        </div>

        <div className="lg:col-span-4">
          <DonutChartCard
            title="Score Band Breakdown"
            description="Distribution across performance tiers"
            centerValue={`${avgPct}%`}
            centerLabel="Avg Score"
            data={[
              { name: "Distinction (85%+)", value: distinction, color: "#6366f1" },
              { name: "Proficient (65-84%)", value: proficient, color: "#06b6d4" },
              { name: "Passing (40-64%)", value: passBand, color: "#10b981" },
              { name: "Below 40%", value: lowBand, color: "#f43f5e" },
            ]}
          />
        </div>

        <Card className="lg:col-span-4">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Award className="size-4 text-violet-600" />
              Mastery Score Circles
            </CardTitle>
            <CardDescription>Average, peak score &amp; course accuracy</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4 pt-1">
              <RadialProgressRing
                percentage={avgPct}
                label="Overall Avg"
                sublabel={`${releasedAttempts.length} released`}
                size={96}
                strokeColor="#6366f1"
              />
              <RadialProgressRing
                percentage={bestPct}
                label="Best Score"
                sublabel="Peak result"
                size={96}
                strokeColor="#10b981"
              />
              {courseRings.slice(0, 2).map(([code, stat]) => (
                <RadialProgressRing
                  key={code}
                  percentage={Math.round(stat.sum / stat.count)}
                  label={code}
                  sublabel={`${stat.count} exam${stat.count > 1 ? "s" : ""}`}
                  size={84}
                  strokeWidth={8}
                  strokeColor="#8b5cf6"
                />
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function AttemptDetailPieCharts({
  obtainedMarks,
  totalMarks,
  percentage,
  correctCount,
  incorrectCount,
  unansweredCount,
  pendingCount,
  subjectStats,
}: {
  obtainedMarks: number;
  totalMarks: number;
  percentage: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  pendingCount: number;
  subjectStats: Array<{ subject: string; earned: number; max: number }>;
}) {
  const answeredTotal = correctCount + incorrectCount;
  const accuracy =
    answeredTotal > 0 ? Math.round((correctCount / answeredTotal) * 100) : Math.round(percentage);

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <div className="lg:col-span-7">
        <DonutChartCard
          title="Question Accuracy Pie Breakdown"
          description="Exact ratio of correct, incorrect, pending & skipped responses"
          centerValue={`${accuracy}%`}
          centerLabel="Accuracy"
          data={[
            { name: "Correct", value: correctCount, color: "#10b981" },
            { name: "Incorrect", value: incorrectCount, color: "#f43f5e" },
            { name: "Pending Manual", value: pendingCount, color: "#f59e0b" },
            { name: "Unanswered", value: unansweredCount, color: "#64748b" },
          ]}
        />
      </div>

      <Card className="lg:col-span-5">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Target className="size-4 text-emerald-600" />
            Score &amp; Subject Circles
          </CardTitle>
          <CardDescription>
            {obtainedMarks} / {totalMarks} marks earned across sections
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center justify-around gap-4 py-2">
            <RadialProgressRing
              percentage={percentage}
              label="Final Percentage"
              sublabel={`${obtainedMarks}/${totalMarks} marks`}
              size={112}
              strokeColor={percentage >= 40 ? "#10b981" : "#f43f5e"}
            />
            {subjectStats.slice(0, 3).map((s) => {
              const pct = s.max > 0 ? Math.round((s.earned / s.max) * 100) : 0;
              return (
                <RadialProgressRing
                  key={s.subject}
                  percentage={pct}
                  label={s.subject}
                  sublabel={`${s.earned}/${s.max}m`}
                  size={96}
                  strokeWidth={9}
                  strokeColor="#6366f1"
                />
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export interface AdminResultAttemptLite {
  status: string;
  percentage: number;
  passed: boolean | null;
  courseCode?: string | null;
}

export function AdminResultsPieSummary({
  attempts,
}: {
  attempts: AdminResultAttemptLite[];
}) {
  if (attempts.length === 0) return null;

  const passed = attempts.filter((a) => a.status !== "pending_evaluation" && a.passed === true).length;
  const failed = attempts.filter((a) => a.status !== "pending_evaluation" && a.passed === false).length;
  const pending = attempts.filter((a) => a.status === "pending_evaluation" || a.passed === null).length;

  const passRate = passed + failed > 0 ? Math.round((passed / (passed + failed)) * 100) : 0;
  const avgPct = Math.round(
    attempts.reduce((s, a) => s + Number(a.percentage || 0), 0) / attempts.length
  );

  const distinction = attempts.filter((a) => Number(a.percentage) >= 85).length;
  const firstClass = attempts.filter(
    (a) => Number(a.percentage) >= 65 && Number(a.percentage) < 85
  ).length;
  const passing = attempts.filter(
    (a) => Number(a.percentage) >= 40 && Number(a.percentage) < 65
  ).length;
  const belowPass = attempts.filter((a) => Number(a.percentage) < 40).length;

  const courseTotals = new Map<string, { sum: number; count: number }>();
  for (const a of attempts) {
    const code = a.courseCode || "Course";
    const cur = courseTotals.get(code) || { sum: 0, count: 0 };
    courseTotals.set(code, { sum: cur.sum + Number(a.percentage || 0), count: cur.count + 1 });
  }
  const topCourses = Array.from(courseTotals.entries()).slice(0, 4);

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <div className="lg:col-span-4">
        <DonutChartCard
          title="Result Outcome Split"
          description="Pass, fail & pending manual grading"
          centerValue={`${passRate}%`}
          centerLabel="Pass Rate"
          data={[
            { name: "Passed", value: passed, color: "#10b981" },
            { name: "Failed", value: failed, color: "#f43f5e" },
            { name: "Needs Grading", value: pending, color: "#f59e0b" },
          ]}
        />
      </div>

      <div className="lg:col-span-4">
        <DonutChartCard
          title="Score Tier Distribution"
          description="Grade bracket breakdown across attempts"
          centerValue={`${avgPct}%`}
          centerLabel="Class Avg"
          data={[
            { name: "Distinction (85%+)", value: distinction, color: "#6366f1" },
            { name: "First Class (65-84%)", value: firstClass, color: "#06b6d4" },
            { name: "Pass (40-64%)", value: passing, color: "#10b981" },
            { name: "Below 40%", value: belowPass, color: "#f43f5e" },
          ]}
        />
      </div>

      <Card className="lg:col-span-4">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingUp className="size-4 text-indigo-600" />
              Course Mastery Circles
            </CardTitle>
            <Badge variant="violet" className="gap-1">
              <CheckCircle2 className="size-3" /> {attempts.length} total
            </Badge>
          </div>
          <CardDescription>Average examination score per course</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4 pt-1">
            {topCourses.map(([code, stat]) => (
              <RadialProgressRing
                key={code}
                percentage={Math.round(stat.sum / stat.count)}
                label={code}
                sublabel={`${stat.count} submission${stat.count > 1 ? "s" : ""}`}
                size={90}
                strokeWidth={9}
                strokeColor="#6366f1"
              />
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
