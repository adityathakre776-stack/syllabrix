import Link from "next/link";
import { GraduationCap } from "lucide-react";
import { requireStudent } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { formatDateTime, getCurrentTimestamp } from "@/lib/utils";
import { StudentOverallResultCharts } from "@/components/results/result-charts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const dynamic = "force-dynamic";

export default async function StudentResultsPage() {
  const ctx = await requireStudent();
  const userClient = await createClient();
  const db = hasAdminSecretKey() ? createAdminClient() : userClient;
  const nowTimestamp = getCurrentTimestamp();

  const { data: attempts } = await db
    .from("examination_attempts")
    .select(
      "id, status, obtained_marks, total_marks, percentage, passed, submitted_at, examinations(id, title, results_published, result_visibility, ends_at, courses(code, title))"
    )
    .eq("student_id", ctx.student.id)
    .neq("status", "in_progress")
    .order("submitted_at", { ascending: false });

  const chartAttempts = (attempts ?? []).map((a) => {
    const ex = a.examinations as unknown as {
      results_published: boolean;
      result_visibility: string;
      ends_at: string;
      courses: { code: string } | null;
    } | null;
    const released =
      ex?.results_published ||
      ex?.result_visibility === "instant" ||
      (ex?.result_visibility === "after_end" &&
        nowTimestamp >= new Date(ex.ends_at).getTime());

    return {
      id: a.id,
      percentage: Number(a.percentage ?? 0),
      passed: a.passed,
      status: a.status,
      released: Boolean(released),
      courseCode: ex?.courses?.code || "General",
    };
  });

  return (
    <div className="space-y-6 syllabrix-fade-up">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">My Examination Results</h1>
        <p className="text-sm text-muted-foreground">
          Review interactive pie charts, score mastery rings, and detailed answer breakdowns.
        </p>
      </div>

      <StudentOverallResultCharts attempts={chartAttempts} />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Submitted Attempts ({attempts?.length ?? 0})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {!attempts || attempts.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<GraduationCap className="size-6" />}
                title="No examination results yet"
                description="Complete an examination to view your verified results here."
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Examination</TableHead>
                  <TableHead>Course</TableHead>
                  <TableHead>Score</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Submitted</TableHead>
                  <TableHead className="text-right">Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {attempts.map((a) => {
                  const ex = a.examinations as unknown as {
                    title: string;
                    results_published: boolean;
                    result_visibility: string;
                    ends_at: string;
                    courses: { code: string } | null;
                  } | null;

                  const released =
                    ex?.results_published ||
                    ex?.result_visibility === "instant" ||
                    (ex?.result_visibility === "after_end" &&
                      nowTimestamp >= new Date(ex.ends_at).getTime());

                  return (
                    <TableRow key={a.id}>
                      <TableCell className="font-semibold">{ex?.title || "Examination"}</TableCell>
                      <TableCell>
                        <Badge variant="violet">{ex?.courses?.code || "—"}</Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {released
                          ? `${a.obtained_marks} / ${a.total_marks} (${a.percentage}%)`
                          : "Withheld until release"}
                      </TableCell>
                      <TableCell>
                        {!released ? (
                          <Badge variant="secondary">Pending Release</Badge>
                        ) : a.status === "pending_evaluation" ? (
                          <Badge variant="warning">Pending Evaluation</Badge>
                        ) : (
                          <Badge variant={a.passed ? "success" : "destructive"}>
                            {a.passed ? "Passed" : "Failed"}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateTime(a.submitted_at)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="outline" asChild>
                          <Link href={`/student/results/${a.id}`}>View Breakdown</Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
