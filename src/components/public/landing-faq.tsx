"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

const FAQS = [
  {
    q: "How does the AI Question Paper Generator protect academic integrity?",
    a: "All uploaded PDFs, DOCX files, and scanned images run through text/OCR extraction and AI structuring into a pending review queue. Administrators must approve, edit, or reject every question before it enters the Question Bank or any live examination.",
  },
  {
    q: "Are exam answer keys ever exposed to students during an active test?",
    a: "Never. Question bank answer keys, correct option flags, and explanations are strictly guarded by Postgres Row Level Security and server-side evaluation endpoints. Results and explanations are revealed only when allowed by examination settings.",
  },
  {
    q: "Can students create their own practice tests?",
    a: "Yes. Students can filter published question banks by course, subject, chapter, topic, difficulty, and question type to generate timed custom practice tests with post-submission explanations.",
  },
  {
    q: "What happens if an AI API key or SMTP server is not configured?",
    a: "SYLLABRIX never simulates fake AI output. Document extraction via PDF.js/Tesseract OCR and manual question creation continue working, while unconfigured AI/SMTP services clearly show their configuration status in Admin Settings.",
  },
  {
    q: "How are student accounts provisioned and secured?",
    a: "Administrators can create individual student accounts or import batches via CSV with auto-generated secure temporary passwords and mandatory password rotation on first sign-in. Self-registration can also be toggled in System Settings.",
  },
];

export function LandingFaq() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="space-y-3">
      {FAQS.map((item, idx) => {
        const isOpen = openIndex === idx;
        return (
          <div
            key={item.q}
            className="rounded-2xl border border-border bg-card transition-colors"
          >
            <button
              onClick={() => setOpenIndex(isOpen ? null : idx)}
              className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left"
              aria-expanded={isOpen}
            >
              <span className="text-sm font-semibold text-foreground sm:text-base">
                {item.q}
              </span>
              <ChevronDown
                className={cn(
                  "size-4 shrink-0 text-muted-foreground transition-transform duration-200",
                  isOpen && "rotate-180 text-indigo-600 dark:text-indigo-400"
                )}
              />
            </button>
            {isOpen ? (
              <div className="border-t border-border/60 px-6 py-4 text-sm leading-relaxed text-muted-foreground">
                {item.a}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
