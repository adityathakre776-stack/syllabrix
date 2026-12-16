import Link from "next/link";
import { ShieldCheck, Sparkles, Target, Users } from "lucide-react";
import { SiteHeader } from "@/components/public/site-header";
import { SiteFooter } from "@/components/public/site-footer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function AboutPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1 mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <Badge variant="violet">About SYLLABRIX</Badge>
          <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-foreground">
            Built for rigorous learning, fair assessment, and modern pedagogy
          </h1>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
            SYLLABRIX was architected to bridge the gap between legacy institutional ERP portals
            and fragmented quiz tools. Administrators get complete command over curricula,
            verified question banks, and examination delivery, while students receive an
            empowering workspace to learn, practice, and master every topic.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          <Card>
            <CardContent className="p-6">
              <Target className="size-6 text-indigo-600 dark:text-indigo-400" />
              <h3 className="mt-4 text-lg font-semibold">Human-in-the-Loop AI</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                AI speeds up digitizing question papers and building variations, while strict
                admin review ensures zero unverified answers ever reach students.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <ShieldCheck className="size-6 text-emerald-600 dark:text-emerald-400" />
              <h3 className="mt-4 text-lg font-semibold">Database-Level Isolation</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                Powered by PostgreSQL Row Level Security, server-side timing validation, and
                immutable audit trails across all examinations and submissions.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <Users className="size-6 text-blue-700 dark:text-blue-400" />
              <h3 className="mt-4 text-lg font-semibold">Multi-Batch Scalability</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                Support multiple branches, semesters, batches, instructors, and customized access
                policies from a single unified console.
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="mt-12 rounded-2xl border border-border bg-card p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2">
              <Sparkles className="size-5 text-indigo-600" />
              Explore SYLLABRIX in action
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Browse available courses or sign in to access your dashboard.
            </p>
          </div>
          <div className="flex gap-3">
            <Button variant="outline" asChild><Link href="/courses">Courses</Link></Button>
            <Button variant="violet" asChild><Link href="/login">Sign In</Link></Button>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
