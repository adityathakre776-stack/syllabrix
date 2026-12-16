import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-card">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <BrandLogo href="/" />
            <p className="mt-4 max-w-md text-sm leading-relaxed text-muted-foreground">
              SYLLABRIX unifies course delivery, AI-assisted question bank engineering,
              proctored examinations, assignment workflows, and actionable analytics in one
              modern educational workspace.
            </p>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-foreground">Platform</h4>
            <ul className="mt-3 space-y-2.5 text-sm text-muted-foreground">
              <li><Link href="/features" className="hover:text-foreground">Features</Link></li>
              <li><Link href="/courses" className="hover:text-foreground">Course Catalog</Link></li>
              <li><Link href="/about" className="hover:text-foreground">About SYLLABRIX</Link></li>
              <li><Link href="/contact" className="hover:text-foreground">Contact & Support</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-foreground">Access</h4>
            <ul className="mt-3 space-y-2.5 text-sm text-muted-foreground">
              <li><Link href="/login" className="hover:text-foreground">Student & Admin Login</Link></li>
              <li><Link href="/register" className="hover:text-foreground">Student Registration</Link></li>
              <li><Link href="/forgot-password" className="hover:text-foreground">Password Recovery</Link></li>
              <li><Link href="/setup" className="hover:text-foreground">First-Time Admin Setup</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row">
          <p>© {new Date().getFullYear()} SYLLABRIX. Learn • Practice • Master.</p>
          <p>Built with Next.js App Router, Supabase PostgreSQL & Row Level Security.</p>
        </div>
      </div>
    </footer>
  );
}
