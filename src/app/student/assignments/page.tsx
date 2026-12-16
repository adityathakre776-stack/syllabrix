import Link from "next/link";
import { BookMarked, CalendarClock } from "lucide-react";
import { requireStudent } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime, getCurrentTimestamp } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export const dynamic = "force-dynamic";

export default async function StudentAssignmentsPage() {
  const ctx = await requireStudent();
  const supabase = await createClient();
  const nowTimestamp = getCurrentTimestamp();

  const [{ data: assignments }, { data: submissions }] = await Promise.all([
    supabase
      .from("assignments")
      .select("*, courses(code, title), subjects(title)")
      .is("deleted_at", null)
      .order("due_at", { ascending: true }),
    supabase
      .from("assignment_submissions")
      .select("*")
      .eq("student_id", ctx.student.id),
  ]);

  const subMap = new Map((submissions ?? []).map((s) => [s.assignment_id, s]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Assignments</h1>
        <p className="text-sm text-muted-foreground">
          Download reference files, submit solutions before deadlines, and review teacher feedback.
        </p>
      </div>

      {!assignments || assignments.length === 0 ? (
        <EmptyState
          icon={<BookMarked className="size-6" />}
          title="No assignments posted yet"
          description="Assignments published for your courses and batch will appear here."
        />
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {assignments.map((asg) => {
            const sub = subMap.get(asg.id);
            const pastDue = nowTimestamp > new Date(asg.due_at).getTime();
            return (
              <Card key={asg.id} className="flex flex-col">
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="violet">
                      {(asg.courses as unknown as { code: string })?.code}
                    </Badge>
                    <Badge
                      variant={
                        sub?.status === "graded"
                          ? "success"
                          : sub
                            ? "warning"
                            : pastDue
                              ? "destructive"
                              : "secondary"
                      }
                    >
                      {sub ? sub.status : pastDue ? "Past Due" : "Pending"}
                    </Badge>
                  </div>
                  <CardTitle className="mt-2 line-clamp-1">{asg.title}</CardTitle>
                </CardHeader>
                <CardContent className="flex-1 space-y-2 text-xs text-muted-foreground">
                  <p className="line-clamp-2">
                    {asg.description || asg.instructions || "Review full instructions inside."}
                  </p>
                  <p className="flex items-center gap-1.5 pt-1">
                    <CalendarClock className="size-3.5 text-indigo-500" />
                    Due: {formatDateTime(asg.due_at)}
                  </p>
                  <p>Max Marks: {asg.max_marks}</p>
                  {sub?.status === "graded" ? (
                    <p className="font-semibold text-emerald-600">
                      Score: {sub.marks_obtained} / {asg.max_marks}
                    </p>
                  ) : null}
                </CardContent>
                <CardFooter>
                  <Button variant="violet" className="w-full" asChild>
                    <Link href={`/student/assignments/${asg.id}`}>
                      {sub ? "View Submission" : "Open & Submit"}
                    </Link>
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
