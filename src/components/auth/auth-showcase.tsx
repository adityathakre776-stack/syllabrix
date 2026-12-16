import { Bot, CheckCircle2, Flame, ShieldCheck, Sparkles, Terminal } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { Badge } from "@/components/ui/badge";

export function AuthShowcase() {
  return (
    <div className="relative hidden overflow-hidden rounded-3xl border border-indigo-400/20 bg-gradient-to-br from-slate-950 via-blue-950 to-indigo-950 p-8 text-white shadow-2xl lg:flex lg:flex-col lg:justify-between">
      {/* Ambient GPU Glow Orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-indigo-500/25 blur-3xl syllabrix-float-slow"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-24 size-72 rounded-full bg-violet-500/20 blur-3xl"
      />

      <div className="relative z-10 space-y-6">
        <div className="flex items-center justify-between">
          <BrandLogo
            href="/"
            className="[&_.text-foreground]:text-white [&_.text-muted-foreground]:text-indigo-200"
          />
          <Badge className="border-white/20 bg-white/10 text-indigo-100">
            <Sparkles className="mr-1 size-3" />
            AI Powered
          </Badge>
        </div>

        <div className="space-y-3 pt-4">
          <h2 className="text-3xl font-extrabold tracking-tight leading-tight">
            Learn, Practice &amp; Master with Instant AI &amp; Live Analytics.
          </h2>
          <p className="text-sm leading-relaxed text-indigo-100/80">
            Timed exams, automated assignments, GitHub-style MCQ &amp; study-time tracking, and
            an instant ChatGPT-speed AI doubt &amp; coding assistant.
          </p>
        </div>

        {/* Floating Live Preview Cards */}
        <div className="space-y-3 pt-2 syllabrix-float-slow">
          <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
            <div className="flex items-center justify-between text-xs font-semibold text-indigo-200">
              <span className="flex items-center gap-1.5">
                <Bot className="size-4 text-emerald-300" />
                AI Doubt &amp; Code Solver
              </span>
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] text-emerald-200">
                ~0.5s Stream
              </span>
            </div>
            <div className="mt-2.5 flex items-start gap-2 rounded-xl bg-slate-950/60 p-3 font-mono text-[11px] text-slate-200">
              <Terminal className="mt-0.5 size-3.5 shrink-0 text-indigo-300" />
              <span>
                Explain pointer reversal in C &amp; trace time complexity O(n)…
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-md">
              <div className="flex items-center gap-1.5 text-[11px] text-indigo-200">
                <Flame className="size-3.5 text-amber-300" />
                Activity Streak
              </div>
              <p className="mt-1 text-lg font-bold">14 Days</p>
              <div className="mt-2 flex gap-1">
                {[1, 2, 3, 4, 3, 2, 4].map((lvl, idx) => (
                  <span
                    key={idx}
                    className={`h-2.5 flex-1 rounded-xs ${
                      lvl === 4
                        ? "bg-emerald-400"
                        : lvl === 3
                          ? "bg-emerald-500/80"
                          : lvl === 2
                            ? "bg-emerald-600/70"
                            : "bg-white/20"
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-md">
              <div className="flex items-center gap-1.5 text-[11px] text-indigo-200">
                <CheckCircle2 className="size-3.5 text-emerald-300" />
                MCQ Accuracy
              </div>
              <p className="mt-1 text-lg font-bold">94.2%</p>
              <p className="mt-1.5 text-[11px] text-indigo-100/75">
                Auto-saved &amp; RLS verified
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-5 text-xs text-indigo-100/75">
        <span className="flex items-center gap-1.5">
          <ShieldCheck className="size-4 text-emerald-300" />
          Protected by Supabase Auth + RLS
        </span>
        <span>SYLLABRIX v2</span>
      </div>
    </div>
  );
}
