import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  GraduationCap,
  Layers,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  Wand2,
} from "lucide-react";
import { SiteHeader } from "@/components/public/site-header";
import { SiteFooter } from "@/components/public/site-footer";
import { LandingFaq } from "@/components/public/landing-faq";
import { MotionReveal } from "@/components/public/motion-reveal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

const PLATFORM_FEATURES = [
  {
    icon: Wand2,
    title: "AI Question Paper Studio",
    description:
      "Upload PDFs, scans, screenshots, or DOCX files. Extract text via PDF.js + Tesseract OCR, generate balanced question sets, review every item, and export print-ready PDFs.",
  },
  {
    icon: ClipboardCheck,
    title: "Tamper-Proof Exam Engine",
    description:
      "Server-validated countdown timers, randomized questions & options, negative marking, auto-save, mark-for-review palettes, and zero exposed answer keys.",
  },
  {
    icon: BookOpen,
    title: "Structured Curriculum Hierarchy",
    description:
      "Organize courses, subjects, chapters, topics, study materials, and batch enrollments across multiple branches and semesters.",
  },
  {
    icon: Sparkles,
    title: "Custom Practice Test Builder",
    description:
      "Students build personalized practice sessions filtered by subject, chapter, difficulty, and question type with instant post-submission analytics.",
  },
  {
    icon: Bot,
    title: "AI Study Assistant",
    description:
      "Context-aware academic tutor supporting question screenshots, PDFs, step-by-step explanations, coding walkthroughs, and revision notes.",
  },
  {
    icon: Mail,
    title: "Automated Email & Notifications",
    description:
      "Queue-backed SMTP communication with retry tracking, customizable templates, bulk course announcements, and instant in-app alerts.",
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Structure Curriculum & Enroll",
    description:
      "Create courses, subjects, chapters, and student batches—individually or via bulk CSV import with forced first-login password rotation.",
  },
  {
    step: "02",
    title: "Build Question Banks with AI",
    description:
      "Upload past papers or lecture notes. Extract and generate MCQs, descriptive, coding, and SQL questions behind an admin approval gate.",
  },
  {
    step: "03",
    title: "Deliver Exams & Assignments",
    description:
      "Schedule timed examinations and graded assignments with reference files, file submission rules, and anti-IDOR server validation.",
  },
  {
    step: "04",
    title: "Analyze & Accelerate Mastery",
    description:
      "Review automated scores, evaluate descriptive answers, export CSV/PDF performance reports, and track student streaks and rankings.",
  },
];

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-border syllabrix-grid-bg">
          <div className="pointer-events-none absolute inset-x-0 -top-40 -z-10 transform-gpu overflow-hidden blur-3xl">
            <div className="mx-auto h-96 w-[44rem] rounded-full bg-gradient-to-tr from-blue-700/20 via-indigo-500/20 to-violet-500/20" />
          </div>

          <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
            <div className="grid items-center gap-12 lg:grid-cols-12">
              <div className="lg:col-span-7 syllabrix-fade-up">
                <Badge variant="violet" className="mb-5 px-3 py-1">
                  <Sparkles className="size-3.5" />
                  Learn • Practice • Master
                </Badge>
                <h1 className="text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl lg:text-6xl">
                  The AI-Powered{" "}
                  <span className="bg-gradient-to-r from-blue-800 via-indigo-600 to-violet-600 bg-clip-text text-transparent dark:from-blue-400 dark:via-indigo-400 dark:to-violet-400">
                    Learning & Examination
                  </span>{" "}
                  Command Platform
                </h1>
                <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted-foreground">
                  SYLLABRIX empowers institutions and educators to manage courses, build
                  verified question banks from uploaded papers with AI + OCR, conduct secure
                  online examinations, and track every student&apos;s mastery in real time.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <Button size="lg" variant="violet" asChild>
                    <Link href="/register">
                      Get Started
                      <ArrowRight className="size-4" />
                    </Link>
                  </Button>
                  <Button size="lg" variant="outline" asChild>
                    <Link href="/login">Student Login</Link>
                  </Button>
                  <Button size="lg" variant="ghost" asChild>
                    <Link href="/courses">Browse Courses</Link>
                  </Button>
                </div>

                <div className="mt-10 grid grid-cols-3 gap-6 border-t border-border/80 pt-8">
                  <div>
                    <p className="text-2xl font-bold text-foreground">9 Types</p>
                    <p className="text-xs text-muted-foreground">MCQ, Coding, SQL & Descriptive</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-foreground">Zero-Leak</p>
                    <p className="text-xs text-muted-foreground">RLS-Enforced Answer Protection</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-foreground">PDF + OCR</p>
                    <p className="text-xs text-muted-foreground">Human-Approved AI Generation</p>
                  </div>
                </div>
              </div>

              {/* Interactive Product Visual Mockup */}
              <div className="lg:col-span-5 syllabrix-fade-up">
                <div className="relative rounded-3xl border border-border bg-card p-5 shadow-2xl syllabrix-float-slow">
                  <div className="flex items-center justify-between border-b border-border pb-4">
                    <div className="flex items-center gap-2.5">
                      <div className="flex size-9 items-center justify-center rounded-xl bg-blue-900 text-white">
                        <GraduationCap className="size-5" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-foreground">SYLLABRIX Studio</p>
                        <p className="text-xs text-muted-foreground">
                          AI Paper Engine & Live Exam Suite
                        </p>
                      </div>
                    </div>
                    <Badge variant="success">RLS Secured</Badge>
                  </div>

                  <div className="mt-4 space-y-3">
                    <div className="rounded-xl border border-indigo-200/70 bg-indigo-50/70 p-3.5 dark:border-indigo-500/25 dark:bg-indigo-500/10">
                      <div className="flex items-center justify-between text-xs font-semibold text-indigo-800 dark:text-indigo-300">
                        <span className="flex items-center gap-1.5">
                          <Wand2 className="size-3.5" />
                          AI Question Extractor
                        </span>
                        <span>Review Gate Active</span>
                      </div>
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        Extracted 24 questions from scanned midterm PDF via Tesseract OCR &amp;
                        PDF.js — ready for admin approval.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-xl border border-border bg-background p-3.5">
                        <p className="text-xs text-muted-foreground">Active Examination</p>
                        <p className="mt-1 text-sm font-bold text-foreground">Data Structures</p>
                        <p className="mt-2 font-mono text-xs text-indigo-600 dark:text-indigo-400">
                          01:14:22 remaining
                        </p>
                      </div>
                      <div className="rounded-xl border border-border bg-background p-3.5">
                        <p className="text-xs text-muted-foreground">Batch Mastery</p>
                        <p className="mt-1 text-sm font-bold text-foreground">88.4% Avg</p>
                        <p className="mt-2 text-xs text-emerald-600 dark:text-emerald-400">
                          94% Pass Rate
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs">
                      <span className="flex items-center gap-2 text-foreground font-medium">
                        <ShieldCheck className="size-4 text-emerald-600" />
                        Server-side timer &amp; IDOR protection verified
                      </span>
                      <Lock className="size-3.5 text-muted-foreground" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Feature Cards */}
        <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <MotionReveal className="mx-auto max-w-2xl text-center">
            <Badge variant="violet">Platform Capabilities</Badge>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              Everything required to run modern academic programs
            </h2>
            <p className="mt-3 text-muted-foreground">
              Built from the ground up with strict role-based security, real PostgreSQL persistence,
              and clean SaaS ergonomics.
            </p>
          </MotionReveal>

          <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {PLATFORM_FEATURES.map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <MotionReveal key={feat.title} delay={idx * 0.05}>
                  <Card className="group h-full transition-all duration-200 hover:-translate-y-1 hover:border-indigo-300 hover:shadow-md dark:hover:border-indigo-500/40">
                    <CardContent className="p-6">
                      <div className="mb-4 flex size-11 items-center justify-center rounded-xl bg-blue-950 text-white transition-transform duration-200 group-hover:scale-105 dark:bg-indigo-500/20 dark:text-indigo-300">
                        <Icon className="size-5" />
                      </div>
                      <h3 className="text-lg font-semibold text-foreground">{feat.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        {feat.description}
                      </p>
                    </CardContent>
                  </Card>
                </MotionReveal>
              );
            })}
          </div>
        </section>

        {/* Deep-Dive Showcase Sections */}
        <section className="border-y border-border bg-card/50">
          <div className="mx-auto max-w-7xl space-y-20 px-4 py-20 sm:px-6 lg:px-8">
            {/* AI Question Generation */}
            <div className="grid items-center gap-10 lg:grid-cols-2">
              <MotionReveal>
                <div>
                  <Badge variant="violet">
                    <UploadCloud className="size-3.5" />
                    AI Question Paper Generator
                  </Badge>
                  <h3 className="mt-3 text-2xl font-bold text-foreground sm:text-3xl">
                    From raw PDFs, screenshots &amp; DOCX to approved Question Papers
                  </h3>
                  <p className="mt-3 text-muted-foreground">
                    Upload typed or scanned question papers. SYLLABRIX extracts text via PDF.js,
                    DOCX parsing, and Tesseract OCR, structures questions by difficulty and type,
                    and presents every generated item in an editable review workbench before saving.
                  </p>
                  <ul className="mt-5 space-y-2.5 text-sm text-foreground">
                    {[
                      "Configure MCQ, descriptive, and coding distribution + easy/medium/hard ratios",
                      "Mandatory human review gate — AI never silently publishes unverified answers",
                      "Export institution-branded PDF papers with student header boxes and answer keys",
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </MotionReveal>
              <MotionReveal delay={0.08}>
                <Card className="p-6 bg-gradient-to-br from-slate-950 via-blue-950 to-indigo-950 text-white border-slate-800 shadow-xl">
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <span className="text-sm font-semibold">Generation Pipeline</span>
                    <span className="rounded-full bg-indigo-500/20 px-2.5 py-0.5 text-xs text-indigo-200">
                      Admin Approval Required
                    </span>
                  </div>
                  <div className="mt-5 space-y-3 text-sm">
                    {[
                      ["1. Document Ingestion", "PDF / Scan / Screenshot / DOCX / Text"],
                      ["2. Text & OCR Layer", "PDF.js + Tesseract.js + Vision AI"],
                      ["3. AI Agent Structuring", "Practice, Assignment, Exam or Paper"],
                      ["4. Side-by-Side Review", "Edit, Approve, Assign & Print PDF"],
                    ].map(([k, v]) => (
                      <div
                        key={k}
                        className="flex items-center justify-between rounded-xl bg-white/5 px-4 py-3 transition-colors hover:bg-white/10"
                      >
                        <span className="font-medium text-white">{k}</span>
                        <span className="text-xs text-indigo-200">{v}</span>
                      </div>
                    ))}
                  </div>
                </Card>
              </MotionReveal>
            </div>

            {/* Examination & Course & Performance Trio */}
            <div className="grid gap-8 lg:grid-cols-3">
              <MotionReveal delay={0.0}>
                <Card className="h-full p-6 hover:-translate-y-1">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-blue-100 text-blue-900 dark:bg-blue-500/15 dark:text-blue-300">
                    <ClipboardCheck className="size-5" />
                  </div>
                  <h3 className="mt-4 text-xl font-bold text-foreground">
                    Examination Management
                  </h3>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Assemble exams from your Question Bank or AI Studio. Enforce attempt limits,
                    individual student or course targeting, negative marking, randomized ordering, and
                    instant or manual result release.
                  </p>
                </Card>
              </MotionReveal>

              <MotionReveal delay={0.07}>
                <Card className="h-full p-6 hover:-translate-y-1">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-indigo-100 text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-300">
                    <Layers className="size-5" />
                  </div>
                  <h3 className="mt-4 text-xl font-bold text-foreground">
                    AI Student Doubt Solver
                  </h3>
                  <p className="mt-2 text-sm text-muted-foreground">
                    ChatGPT-speed streaming tutor supporting pasted code, screenshots, PDFs, step-by-step
                    solutions, complexity analysis, and instant revision notes.
                  </p>
                </Card>
              </MotionReveal>

              <MotionReveal delay={0.14}>
                <Card className="h-full p-6 hover:-translate-y-1">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                    <BarChart3 className="size-5" />
                  </div>
                  <h3 className="mt-4 text-xl font-bold text-foreground">
                    GitHub-Style Analytics
                  </h3>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Track daily MCQ solves, active study time, accuracy splits, exam streaks, and
                    course-wise progress in interactive GitHub-style contribution grids.
                  </p>
                </Card>
              </MotionReveal>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <MotionReveal className="mx-auto max-w-2xl text-center">
            <Badge variant="violet">How It Works</Badge>
            <h2 className="mt-3 text-3xl font-bold text-foreground sm:text-4xl">
              From syllabus upload to certified mastery
            </h2>
          </MotionReveal>

          <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((w, idx) => (
              <MotionReveal key={w.step} delay={idx * 0.06}>
                <Card className="relative h-full overflow-hidden p-6 hover:-translate-y-1">
                  <span className="font-mono text-3xl font-extrabold text-indigo-600/25 dark:text-indigo-400/25">
                    {w.step}
                  </span>
                  <h3 className="mt-3 text-lg font-semibold text-foreground">{w.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{w.description}</p>
                </Card>
              </MotionReveal>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section className="border-t border-border bg-card/40">
          <div className="mx-auto max-w-3xl px-4 py-20 sm:px-6 lg:px-8">
            <div className="mb-10 text-center">
              <Badge variant="violet">FAQ</Badge>
              <h2 className="mt-3 text-3xl font-bold text-foreground">
                Frequently Asked Questions
              </h2>
            </div>
            <LandingFaq />
          </div>
        </section>

        {/* CTA */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center justify-between gap-6 rounded-3xl bg-gradient-to-r from-blue-950 via-indigo-900 to-violet-900 px-8 py-12 text-white shadow-xl lg:flex-row">
            <div>
              <h2 className="text-2xl font-bold sm:text-3xl">
                Ready to modernize your learning &amp; examination workflow?
              </h2>
              <p className="mt-2 max-w-xl text-sm text-indigo-100">
                Sign in with your student or admin credentials, or initialize your institution&apos;s
                first administrator account.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button size="lg" className="bg-white text-slate-900 hover:bg-slate-100" asChild>
                <Link href="/login">
                  <FileText className="size-4" />
                  Sign In
                </Link>
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="border-white/30 bg-white/10 text-white hover:bg-white/20"
                asChild
              >
                <Link href="/setup">Admin Setup</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
