"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export interface CourseStatPoint {
  course: string;
  enrolled: number;
  avgScore: number;
}

export interface ScoreTrendPoint {
  label: string;
  avgPercentage: number;
  attempts: number;
}

export function AdminDashboardCharts({
  courseStats,
  scoreTrend,
}: {
  courseStats: CourseStatPoint[];
  scoreTrend: ScoreTrendPoint[];
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Course-Wise Enrollments &amp; Avg Score</CardTitle>
          <CardDescription>
            Active learners and average examination percentage across published courses.
          </CardDescription>
        </CardHeader>
        <CardContent className="h-72">
          {courseStats.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
              Publish courses and record exam attempts to see course-wise analytics.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={courseStats}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="course" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="enrolled" name="Enrolled Students" fill="#1e3a8a" radius={[6, 6, 0, 0]} />
                <Bar dataKey="avgScore" name="Avg Score (%)" fill="#6366f1" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Student Performance Trend</CardTitle>
          <CardDescription>
            Recent examination submission percentages across recent sessions.
          </CardDescription>
        </CardHeader>
        <CardContent className="h-72">
          {scoreTrend.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
              Performance trends will appear once students complete examinations.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={scoreTrend}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="avgPercentage"
                  name="Avg Score (%)"
                  stroke="#6366f1"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
