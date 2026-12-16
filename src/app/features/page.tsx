import Link from "next/link";
import {
  BarChart3,
  BookOpen,
  Bot,
  ClipboardCheck,
  FileCheck,
  Lock,
  Mail,
  Sparkles,
  Users,
  Wand2,
} from "lucide-react";
import { SiteHeader } from "@/components/public/site-header";
import { SiteFooter } from "@/components/public/site-footer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

const MODULES = [
  {
    icon: Users,
    title: "Student Lifecycle & CSV Provisioning",
    points: [
      "Unique student IDs, usernames & secure temporary passwords",
      "Mandatory password change on first sign-in",
      "Bulk CSV student import and export",
      "Course, branch, semester & batch assignment",
    ],
  },
  {
    icon: BookOpen,
    title: "Curriculum & Study Materials",
    points: [
      "Courses -> Subjects -> Chapters -> Topics hierarchy",
      "Course visibility modes (public, enrolled, batch, private)",
      "Private Storage study materials via signed download URLs",
      "Course announcements & instructor metadata",
    ],
  },
  {
    icon: Wand2,
    title: "AI Question Paper Generator",
    points: [
      "Ingests PDF, Scanned PDF, Images, DOCX & TXT",
      "Client PDF.js text extraction + Tesseract.js OCR",
      "Configurable MCQ, descriptive, coding & difficulty mix",
      "Editable review queue + institution PDF export",
    ],
  },
  {
    icon: ClipboardCheck,
    title: "Secure Examination Engine",
    points: [
      "9 question types including coding & SQL",
      "Server-enforced countdown & auto-submission",
      "Random question & option shuffling + negative marking",
      "Question navigation palette & mark-for-review",
    ],
  },
  {
    icon: FileCheck,
    title: "Assignments & Custom Tests",
    points: [
      "Reference files, deadlines & resubmission policies",
      "Manual grading with marks and teacher feedback",
      "Student custom practice builder with hidden keys",
      "Detailed post-test explanations & accuracy breakdowns",
    ],
  },
  {
    icon: Bot,
    title: "AI Study Assistant & Gamification",
    points: [
      "Persistent study conversations with screenshot/PDF context",
      "Daily learning streaks, XP & achievement badges",
      "Batch leaderboards & saved question bookmarks",
      "Configurable provider adapters & daily usage quotas",
    ],
  },
  {
    icon: BarChart3,
    title: "Analytics & Reporting",
    points: [
      "Course, subject & chapter accuracy breakdowns",
      "Examination rankings & pass/fail distribution",
      "Question-wise difficulty & performance audit",
      "One-click CSV and PDF report exports",
    ],
  },
  {
    icon: Mail,
    title: "SMTP Queue & In-App Notifications",
    points: [
      "Welcome, password reset, exam & result templates",
      "Bulk & targeted course/batch communications",
      "Delivery status tracking & retry queue",
      "Real-time notification center for students & admins",
    ],
  },
  {
    icon: Lock,
    title: "Enterprise Security & Auditing",
    points: [
      "Strict Supabase RLS & zero client-side secret keys",
      "Anti-IDOR checks on every attempt & submission",
      "Soft deletes preserving historical results",
      "Comprehensive admin & authentication audit logs",
    ],
  },
];

export default function FeaturesPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1 mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <Badge variant="violet">
            <Sparkles className="size-3.5" />
            Complete Feature Architecture
          </Badge>
          <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-foreground">
            Every workflow engineered end-to-end
          </h1>
          <p className="mt-3 text-lg text-muted-foreground">
            Explore how SYLLABRIX connects database security, AI extraction, assessment
            automation, and student mastery in one cohesive platform.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {MODULES.map((m) => {
            const Icon = m.icon;
            return (
              <Card key={m.title}>
                <CardContent className="p-6">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                    <Icon className="size-5" />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-foreground">{m.title}</h3>
                  <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                    {m.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2">
                        <span className="mt-1.5 size-1.5 rounded-full bg-indigo-500 shrink-0" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <div className="mt-12 flex justify-center">
          <Button size="lg" variant="violet" asChild>
            <Link href="/register">Start Learning on SYLLABRIX</Link>
          </Button>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
