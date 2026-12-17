import Link from "next/link";
import { BookOpen, Layers, UserCheck } from "lucide-react";
import { createClient, hasPublicSupabaseEnv } from "@/lib/supabase/server";
import { SiteHeader } from "@/components/public/site-header";
import { SiteFooter } from "@/components/public/site-footer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export const dynamic = "force-dynamic";

interface PublicCourseItem {
  id: string;
  code: string;
  title: string;
  description: string | null;
  thumbnail_url: string | null;
  instructor_name: string | null;
  branch: string | null;
  semester: string | null;
  subjects: Array<{ id: string }> | null;
}

export default async function PublicCoursesPage() {
  let courses: PublicCourseItem[] | null = [];
  if (hasPublicSupabaseEnv()) {
    try {
      const supabase = await createClient();
      const { data } = await supabase
        .from("courses")
        .select(
          "id, code, title, description, thumbnail_url, instructor_name, branch, semester, subjects(id)"
        )
        .eq("is_published", true)
        .eq("visibility", "public")
        .is("deleted_at", null)
        .order("created_at", { ascending: false });
      courses = (data as unknown as PublicCourseItem[]) ?? [];
    } catch {
      courses = [];
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <Badge variant="violet">Public Course Catalog</Badge>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
              Explore Published Courses
            </h1>
            <p className="mt-2 max-w-2xl text-muted-foreground">
              Browse publicly listed courses on SYLLABRIX. Enrolled and batch-exclusive courses
              appear automatically inside your student portal after sign-in.
            </p>
          </div>
          <Button variant="violet" asChild>
            <Link href="/login">Sign In to Enroll</Link>
          </Button>
        </div>

        <div className="mt-10">
          {!courses || courses.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="size-6" />}
              title="No public courses published yet"
              description="Administrators can publish courses with public visibility from the Admin Console, or students can sign in to view batch-assigned courses."
              action={
                <Button variant="outline" asChild>
                  <Link href="/login">Sign In to Student Portal</Link>
                </Button>
              }
            />
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {courses.map((course) => {
                const subjectCount = Array.isArray(course.subjects)
                  ? course.subjects.length
                  : 0;
                return (
                  <Card key={course.id} className="flex flex-col overflow-hidden">
                    {course.thumbnail_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={course.thumbnail_url}
                        alt={course.title}
                        className="h-44 w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-44 items-center justify-center bg-gradient-to-br from-blue-950 via-indigo-900 to-violet-800 text-white">
                        <BookOpen className="size-12 opacity-80" />
                      </div>
                    )}
                    <CardHeader>
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="violet">{course.code}</Badge>
                        {course.semester ? (
                          <span className="text-xs text-muted-foreground">{course.semester}</span>
                        ) : null}
                      </div>
                      <CardTitle className="mt-2 line-clamp-1">{course.title}</CardTitle>
                    </CardHeader>
                    <CardContent className="flex-1 space-y-3 text-sm text-muted-foreground">
                      <p className="line-clamp-3">
                        {course.description || "Structured curriculum with subjects, chapters, and practice assessments."}
                      </p>
                      <div className="flex items-center gap-4 pt-1 text-xs">
                        <span className="flex items-center gap-1">
                          <Layers className="size-3.5 text-indigo-500" />
                          {subjectCount} {subjectCount === 1 ? "Subject" : "Subjects"}
                        </span>
                        {course.instructor_name ? (
                          <span className="flex items-center gap-1">
                            <UserCheck className="size-3.5 text-emerald-500" />
                            {course.instructor_name}
                          </span>
                        ) : null}
                      </div>
                    </CardContent>
                    <CardFooter>
                      <Button className="w-full" variant="outline" asChild>
                        <Link href="/login">Open in Student Portal</Link>
                      </Button>
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
