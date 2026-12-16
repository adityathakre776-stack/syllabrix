"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, ClipboardCheck, Clock, PlayCircle } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";

interface ExamItem {
  id: string;
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string;
  duration_minutes: number;
  total_marks: number;
  passing_marks: number;
  negative_marking_enabled: boolean;
  max_attempts: number;
  status: string;
  courses: { code: string; title: string } | null;
  subjects: { title: string } | null;
}

interface AttemptItem {
  id: string;
  examination_id: string;
  attempt_number: number;
  status: string;
  percentage: number;
  passed: boolean | null;
}

export default function StudentExaminationsPage() {
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [attempts, setAttempts] = useState<AttemptItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    fetch("/api/student/examinations", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setExams(d.examinations ?? []);
        setAttempts(d.attempts ?? []);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Examinations</h1>
        <p className="text-sm text-muted-foreground">
          Scheduled assessments assigned to your courses and batch. Timing and attempts are validated on the server.
        </p>
      </div>

      {loading ? (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
      ) : exams.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="size-6" />}
          title="No examinations assigned"
          description="Upcoming and active examinations will appear here once scheduled by your administrator."
        />
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {exams.map((ex) => {
            const myAttempts = attempts.filter((a) => a.examination_id === ex.id);
            const activeAttempt = myAttempts.find((a) => a.status === "in_progress");
            const latestSubmitted = myAttempts.find((a) => a.status !== "in_progress");
            const startMs = new Date(ex.starts_at).getTime();
            const endMs = new Date(ex.ends_at).getTime();
            const isOpen = now >= startMs && now <= endMs;
            const isUpcoming = now < startMs;
            const exhausted = !activeAttempt && myAttempts.length >= ex.max_attempts;

            return (
              <Card key={ex.id} className="flex flex-col">
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="violet">{ex.courses?.code}</Badge>
                    <Badge
                      variant={
                        isOpen ? "success" : isUpcoming ? "warning" : "secondary"
                      }
                    >
                      {isOpen ? "Open Now" : isUpcoming ? "Upcoming" : "Closed"}
                    </Badge>
                  </div>
                  <CardTitle className="mt-2 line-clamp-1">{ex.title}</CardTitle>
                  {ex.subjects ? (
                    <p className="text-xs text-muted-foreground">{ex.subjects.title}</p>
                  ) : null}
                </CardHeader>
                <CardContent className="flex-1 space-y-2 text-xs text-muted-foreground">
                  <p className="flex items-center gap-1.5">
                    <CalendarClock className="size-3.5 text-indigo-500" />
                    Opens: {formatDateTime(ex.starts_at)}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Clock className="size-3.5 text-indigo-500" />
                    Duration: {ex.duration_minutes} mins • {ex.total_marks} Marks
                  </p>
                  <p>
                    Attempts used: {myAttempts.length} / {ex.max_attempts}{" "}
                    {ex.negative_marking_enabled ? "• Negative Marking" : ""}
                  </p>
                </CardContent>
                <CardFooter className="flex gap-2">
                  {isOpen && !exhausted ? (
                    <Button variant="violet" className="flex-1" asChild>
                      <Link href={`/student/examinations/${ex.id}/take`}>
                        <PlayCircle className="size-4" />
                        {activeAttempt ? "Resume Exam" : "Start Exam"}
                      </Link>
                    </Button>
                  ) : latestSubmitted ? (
                    <Button variant="outline" className="flex-1" asChild>
                      <Link href={`/student/results/${latestSubmitted.id}`}>View Result</Link>
                    </Button>
                  ) : (
                    <Button variant="secondary" className="flex-1" disabled>
                      {isUpcoming ? "Not Started Yet" : "Window Closed"}
                    </Button>
                  )}
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
