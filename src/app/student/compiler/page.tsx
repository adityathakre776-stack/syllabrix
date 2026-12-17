"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Code2, PlayCircle, Sparkles, Terminal } from "lucide-react";
import {
  CodeCompilerStudio,
  type StudioLanguage,
} from "@/components/compiler/code-compiler-studio";
import type { CompilerTestCaseSpec } from "@/lib/compiler/languages";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface PracticeDrill {
  id: string;
  title: string;
  language: StudioLanguage;
  lockedLanguage?: StudioLanguage | null;
  difficulty: "easy" | "medium" | "hard";
  courseCode: string;
  prompt: string;
  starterCode: string;
  sampleStdin?: string;
  expectedOutput?: string;
  testCases?: CompilerTestCaseSpec[];
}

const VALID_LANGS = new Set<StudioLanguage>([
  "c",
  "cpp",
  "python",
  "javascript",
  "java",
  "sql",
]);

function CompilerSeedSync({
  onSeed,
}: {
  onSeed: (seed: { code: string; language: StudioLanguage }) => void;
}) {
  const sp = useSearchParams();
  const from = sp.get("from");

  useEffect(() => {
    if (from !== "ai") return;
    try {
      const raw = sessionStorage.getItem("syllabrix_compiler_seed");
      if (!raw) return;
      const parsed = JSON.parse(raw) as { code?: string; language?: string };
      sessionStorage.removeItem("syllabrix_compiler_seed");
      if (parsed.code) {
        const lang = VALID_LANGS.has(parsed.language as StudioLanguage)
          ? (parsed.language as StudioLanguage)
          : "c";
        queueMicrotask(() => onSeed({ code: parsed.code!, language: lang }));
      }
    } catch {
      // ignore invalid seed
    }
  }, [from, onSeed]);

  return null;
}

export default function StudentCompilerLabPage() {
  const [drills, setDrills] = useState<PracticeDrill[]>([]);
  const [selectedDrill, setSelectedDrill] = useState<PracticeDrill | null>(null);
  const [studioKey, setStudioKey] = useState<string>("default");
  const [editorCode, setEditorCode] = useState<string>(
    `#include <stdio.h>\n\nint main(void) {\n    int rows = 5;\n    for (int i = 1; i <= rows; i++) {\n        for (int s = 1; s <= rows - i; s++) printf(" ");\n        for (int j = 1; j <= i; j++) printf("* ");\n        printf("\\n");\n    }\n    return 0;\n}`
  );
  const [editorLang, setEditorLang] = useState<StudioLanguage>("c");
  const [editorStdin, setEditorStdin] = useState<string>("");
  const [editorExpected, setEditorExpected] = useState<string | undefined>(undefined);

  useEffect(() => {
    fetch("/api/student/compiler/practice", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.drills?.length) {
          setDrills(d.drills);
        }
      })
      .catch(() => {});
  }, []);

  function loadDrill(d: PracticeDrill) {
    setSelectedDrill(d);
    setStudioKey(`drill-${d.id}`);
    setEditorLang(d.language);
    setEditorCode(d.starterCode);
    setEditorStdin(d.sampleStdin || "");
    setEditorExpected(d.expectedOutput);
  }

  const handleSeed = useCallback(({ code, language }: { code: string; language: StudioLanguage }) => {
    setSelectedDrill(null);
    setStudioKey(`ai-${language}`);
    setEditorLang(language);
    setEditorCode(code);
  }, []);

  return (
    <div className="space-y-6 syllabrix-fade-up">
      <Suspense fallback={null}>
        <CompilerSeedSync onSeed={handleSeed} />
      </Suspense>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Terminal className="size-6 text-emerald-600" />
            Real-Time Code Compiler &amp; Practice Lab
          </h1>
          <p className="text-sm text-muted-foreground">
            Compile &amp; debug C, C++, Python, JavaScript, Java, and SQL with live stdout, line-level errors, custom stdin, and AI error debugging.
          </p>
        </div>
        <Badge variant="success" className="gap-1.5">
          <Sparkles className="size-3.5" /> Live Multi-Language Compiler
        </Badge>
      </div>

      {/* Practice Problems / Bank Coding Questions */}
      {drills.length > 0 ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Code2 className="size-4 text-indigo-600" />
              Practice Coding &amp; SQL Sessions ({drills.length})
            </CardTitle>
            <CardDescription>
              Select any practice challenge below to load starter code, sample stdin, and expected output verification.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {drills.slice(0, 8).map((drill) => {
              const active = selectedDrill?.id === drill.id;
              return (
                <button
                  key={drill.id}
                  type="button"
                  onClick={() => loadDrill(drill)}
                  className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all hover:-translate-y-0.5 cursor-pointer ${
                    active
                      ? "border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600 dark:bg-indigo-500/15"
                      : "border-border bg-background hover:border-indigo-300"
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <Badge variant="violet" className="text-[10px]">
                        {drill.language.toUpperCase()}
                      </Badge>
                      <Badge variant="outline" className="text-[10px] capitalize">
                        {drill.difficulty}
                      </Badge>
                    </div>
                    <p className="line-clamp-2 text-xs font-semibold text-foreground">
                      {drill.title}
                    </p>
                  </div>
                  <span className="mt-2.5 flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                    <PlayCircle className="size-3.5" /> Open in Lab
                  </span>
                </button>
              );
            })}
          </CardContent>
        </Card>
      ) : null}

      {selectedDrill ? (
        <Card className="border-indigo-200 dark:border-indigo-500/30">
          <CardContent className="flex flex-wrap items-start justify-between gap-3 p-4 text-sm">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge variant="violet">{selectedDrill.courseCode}</Badge>
                <span className="font-semibold">{selectedDrill.title}</span>
              </div>
              <p className="whitespace-pre-wrap text-xs text-muted-foreground">
                {selectedDrill.prompt}
              </p>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <CodeCompilerStudio
        key={studioKey}
        value={editorCode}
        onChange={setEditorCode}
        initialLanguage={editorLang}
        lockedLanguage={selectedDrill?.lockedLanguage || null}
        initialStdin={editorStdin}
        initialExpectedOutput={editorExpected}
        initialTestCases={selectedDrill?.testCases}
        allowAiDebug={true}
      />
    </div>
  );
}
