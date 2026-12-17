import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiAuthContext } from "@/lib/auth/session";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { generateWithAi, getAiProviderStatus } from "@/lib/ai/provider";
import { preprocessImageForVision } from "@/lib/ai/image-preprocess";
import {
  type CompilerTestCaseSpec,
  type StudioLanguage,
  inferStudioLanguage,
  normalizeCompilerLanguage,
  parseCodingTestCases,
  resolveCourseCompilerLanguage,
} from "@/lib/compiler/languages";
import { logAuditEvent } from "@/lib/audit";

const generateRequestSchema = z
  .object({
    courseId: z.string().uuid(),
    subjectId: z.string().uuid().optional().nullable().or(z.literal("")),
    chapterId: z.string().uuid().optional().nullable().or(z.literal("")),
    outputMode: z
      .enum(["practice", "assignment", "test", "paper"])
      .default("paper"),
    extractionMode: z.enum(["verbatim", "synthesize"]).default("verbatim"),
    sourceFileName: z.string().max(200).optional(),
    sourceMimeType: z.string().max(120).optional(),
    extractionMethod: z
      .enum(["pdfjs", "tesseract_ocr", "mammoth_docx", "plain_text", "multimodal_ai", "manual"])
      .default("pdfjs"),
    extractedText: z.string().trim().default(""),
    mcqCount: z.number().int().min(0).max(50).default(5),
    descriptiveCount: z.number().int().min(0).max(30).default(3),
    codingCount: z.number().int().min(0).max(20).default(0),
    easyPct: z.number().int().min(0).max(100).default(30),
    mediumPct: z.number().int().min(0).max(100).default(50),
    hardPct: z.number().int().min(0).max(100).default(20),
    totalMarks: z.number().positive().max(500).default(50),
    language: z.string().trim().max(40).default("English"),
    includeAnswerKey: z.boolean().default(true),
    includeExplanations: z.boolean().default(true),
    imageBase64: z.string().optional(),
    imageMimeType: z.string().optional(),
  })
  .refine((v) => v.extractedText.length >= 10 || Boolean(v.imageBase64), {
    message: "Provide at least 10 characters of source text/MCQs or upload an image.",
  });

export interface GeneratedQuestionDraft {
  tempId: string;
  questionType:
    | "mcq"
    | "multi_select"
    | "true_false"
    | "fill_blank"
    | "short_answer"
    | "long_answer"
    | "coding"
    | "sql"
    | "image_based";
  difficulty: "easy" | "medium" | "hard";
  questionText: string;
  marks: number;
  negativeMarks: number;
  options: Array<{ optionLabel: string; optionText: string; isCorrect: boolean }>;
  correctAnswer: string;
  explanation: string;
  topicHint?: string;
  codeLanguage?: StudioLanguage;
  codeSnippet?: string;
  sampleStdin?: string;
  expectedOutput?: string;
  testCases?: CompilerTestCaseSpec[];
  reviewStatus: "pending" | "approved" | "rejected";
}

function parseQuestionsDeterministically(rawText: string): GeneratedQuestionDraft[] {
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const drafts: GeneratedQuestionDraft[] = [];
  let current: GeneratedQuestionDraft | null = null;

  for (const line of lines) {
    const qMatch = line.match(/^(?:Q(?:uestion)?\s*)?(\d{1,3})[.):]\s+(.+)/i);
    if (qMatch) {
      if (current) drafts.push(current);
      current = {
        tempId: `ext-${drafts.length + 1}`,
        questionType: "short_answer",
        difficulty: "medium",
        questionText: qMatch[2].trim(),
        marks: 1,
        negativeMarks: 0,
        options: [],
        correctAnswer: "",
        explanation: "",
        reviewStatus: "pending",
      };
      continue;
    }

    const optMatch = line.match(/^\(?([A-Da-d])[.)]\s+(.+)/);
    if (optMatch && current) {
      current.questionType = "mcq";
      current.options.push({
        optionLabel: optMatch[1].toUpperCase(),
        optionText: optMatch[2].trim(),
        isCorrect: false,
      });
      continue;
    }

    const ansMatch = line.match(/^(?:Ans(?:wer)?|Key)[:\-]\s*(.+)/i);
    if (ansMatch && current) {
      const ans = ansMatch[1].trim();
      current.correctAnswer = ans;
      const letter = ans.match(/^[A-Da-d]\b/)?.[0]?.toUpperCase();
      if (letter && current.options.length > 0) {
        current.options = current.options.map((o) => ({
          ...o,
          isCorrect: o.optionLabel === letter,
        }));
      }
    }
  }
  if (current) drafts.push(current);
  return drafts.slice(0, 60);
}

export async function GET() {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  const { data: jobs } = await db
    .from("ai_generation_jobs")
    .select("*, courses(code, title), subjects(code, title), chapters(title)")
    .order("created_at", { ascending: false })
    .limit(25);

  return NextResponse.json({
    aiStatus: getAiProviderStatus(),
    jobs: jobs ?? [],
  });
}

export async function POST(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = generateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid generation config." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  const providerStatus = getAiProviderStatus();

  const { data: courseRow } = await db
    .from("courses")
    .select("code, title")
    .eq("id", d.courseId)
    .maybeSingle();
  const courseCompilerLang = resolveCourseCompilerLanguage(courseRow);

  // Resolve or auto-create a default Subject so Course-only generation works seamlessly
  let resolvedSubjectId = d.subjectId?.trim() || "";
  if (!resolvedSubjectId) {
    const { data: firstSub } = await db
      .from("subjects")
      .select("id")
      .eq("course_id", d.courseId)
      .is("deleted_at", null)
      .order("order_index")
      .limit(1)
      .maybeSingle();

    if (firstSub) {
      resolvedSubjectId = firstSub.id;
    } else {
      const { data: createdSub, error: subErr } = await db
        .from("subjects")
        .insert({
          course_id: d.courseId,
          code: `SUB-${Date.now().toString(36).slice(-4).toUpperCase()}`,
          title: "Core Topics",
          order_index: 1,
        })
        .select("id")
        .single();
      if (subErr || !createdSub) {
        return NextResponse.json(
          { error: subErr?.message || "Could not resolve subject for course." },
          { status: 400 }
        );
      }
      resolvedSubjectId = createdSub.id;
    }
  }

  if (!providerStatus.configured) {
    // Do NOT simulate AI output! Extract verbatim questions deterministically if present
    const extractedQuestions = parseQuestionsDeterministically(d.extractedText);
    const { data: job, error: jobErr } = await db
      .from("ai_generation_jobs")
      .insert({
        created_by: auth.ctx.userId,
        course_id: d.courseId,
        subject_id: resolvedSubjectId,
        chapter_id: d.chapterId || null,
        source_file_name: d.sourceFileName || "Uploaded Document",
        source_mime_type: d.sourceMimeType || null,
        extracted_text: d.extractedText.slice(0, 100000),
        extraction_method: d.extractionMethod,
        generation_config: d,
        generated_questions: extractedQuestions,
        provider: "none",
        model: "deterministic-parser",
        status: "review_pending",
        error_message: providerStatus.reason,
      })
      .select("*")
      .single();

    if (jobErr) return NextResponse.json({ error: jobErr.message }, { status: 400 });

    return NextResponse.json({
      ok: true,
      aiConfigured: false,
      message:
        "AI provider is not configured. Saved extracted document text and parsed verbatim questions for manual review without simulating AI output.",
      job,
    });
  }

  let preparedAttachment:
    | { base64Data: string; mimeType: string; preprocessedByPython: boolean }
    | undefined;

  if (d.imageBase64 && d.imageMimeType) {
    const pre = await preprocessImageForVision(d.imageBase64, d.imageMimeType);
    preparedAttachment = {
      base64Data: pre.base64Data,
      mimeType: pre.mimeType,
      preprocessedByPython: pre.preprocessedByPython,
    };
  }

  const modeContext = {
    practice: "Focus on self-paced concept reinforcement MCQs & short checks.",
    assignment: "Design thoughtful problem-solving, coding, or applied homework tasks.",
    test: "Design rigorous examination items with balanced difficulty & distractors.",
    paper: "Assemble formal question-paper-style items ready for print or online exam.",
  }[d.outputMode];

  const isImageVerbatim =
    d.extractionMode === "verbatim" || Boolean(preparedAttachment);

  const verbatimRules = isImageVerbatim
    ? `CRITICAL VERBATIM EXTRACTION RULES (HIGHEST PRIORITY):
- Extract EVERY SINGLE visible question directly as written (do NOT invent unrelated questions or convert coding questions into MCQs when they are coding/pattern problems).
- When an image is attached, read DIRECTLY from the attached high-resolution preprocessed PNG pixels. Ignore noisy/corrupted OCR characters in the helper text if they differ from the image.
- For ANY asterisk (*), number, symbol, or ASCII pattern (e.g. triangles, pyramids, grids), preserve EVERY row, leading spaces, exact character counts (* vs 1, 22, 333...), line breaks, and sub-parts (a), (b) verbatim inside fenced code blocks (\`\`\`\\n...\\n\`\`\`) inside "questionText". NEVER replace '*' with dots/bullets or collapse rows onto one line!
- Choose accurate "questionType" ("coding" for Write a C/C++/SQL/Python program, "mcq" for multiple-choice, etc.).`
    : `Target distribution:
- MCQs: ${d.mcqCount}
- Descriptive (short/long/fill_blank): ${d.descriptiveCount}
- Coding / SQL: ${d.codingCount}
- Difficulty mix roughly: Easy ${d.easyPct}%, Medium ${d.mediumPct}%, Hard ${d.hardPct}%
- Target total marks across generated items: ~${d.totalMarks}.`;

  const systemPrompt = `You are an expert academic assessment architect and high-precision OCR Vision extractor.
Analyze the source material or attached high-resolution image and produce a JSON object with a single key "questions" containing an array of questions.
Target Output Purpose: ${d.outputMode.toUpperCase()} — ${modeContext}
${courseCompilerLang ? `Course Compiler Lock: ${courseRow?.code || ""} (${courseRow?.title || ""}) -> set "codeLanguage": "${courseCompilerLang}" on ALL coding questions.` : ""}
Strictly follow these rules:
- Output valid JSON ONLY: { "questions": [ ... ] }
- Each item must have:
  "questionType": one of "mcq" | "multi_select" | "true_false" | "fill_blank" | "short_answer" | "long_answer" | "coding" | "sql"
  "difficulty": "easy" | "medium" | "hard"
  "questionText": clear, self-contained question prompt in ${d.language} preserving any multiline code or ASCII/asterisk patterns verbatim
  "marks": number
  "negativeMarks": number (0 if none)
  "topicHint": short detected topic name
  "options": array of { "optionLabel": "A"|"B"|"C"|"D", "optionText": string, "isCorrect": boolean } (4 options for mcq/multi_select, 2 for true_false, [] for coding/descriptive/sql/fill_blank)
  "correctAnswer": string (${d.includeAnswerKey ? "provide accurate verified solution or code/answer" : "leave empty string"})
  "explanation": string (${d.includeExplanations ? "concise step-by-step rationale or logic" : "leave empty string"})
  - FOR "coding" OR "sql" QUESTIONS ALSO INCLUDE:
    "codeLanguage": "${courseCompilerLang || "c"}" (one of "c" | "cpp" | "python" | "javascript" | "java" | "sql")
    "sampleStdin": concrete sample stdin input string matching the problem (or "" if no user input is required, e.g. fixed pattern printing)
    "expectedOutput": exact expected stdout program output corresponding to sampleStdin
    "testCases": array of 1-2 { "name": "Sample 1", "stdin": string, "expectedOutput": string } items so the student compiler can verify outputs live!
${verbatimRules}`;

  const aiResult = await generateWithAi({
    userId: auth.ctx.userId,
    role: "admin",
    feature: "paper_generator",
    reasoningEffort: "none",
    systemPrompt,
    userPrompt: preparedAttachment
      ? `Extract accurately from the attached preprocessed image (${d.sourceFileName || "screenshot"}). Helper text (may contain OCR noise — trust the image pixels first):\n\n${d.extractedText.slice(0, 8000)}`
      : `Source Material (${d.sourceFileName || "pasted text"}):\n\n${d.extractedText.slice(0, 28000)}`,
    jsonMode: true,
    attachment: preparedAttachment
      ? {
          base64Data: preparedAttachment.base64Data,
          mimeType: preparedAttachment.mimeType,
        }
      : undefined,
  });

  if (!aiResult.ok) {
    return NextResponse.json(
      { error: aiResult.error || "AI generation failed." },
      { status: 502 }
    );
  }

  let parsedQuestions: GeneratedQuestionDraft[] = [];
  try {
    const stripped = aiResult.text.replace(/^```json\s*|\s*```$/gi, "").trim();
    const firstBrace = stripped.indexOf("{");
    const lastBrace = stripped.lastIndexOf("}");
    const cleanJson =
      firstBrace !== -1 && lastBrace > firstBrace
        ? stripped.slice(firstBrace, lastBrace + 1)
        : stripped;
    const parsedObj = JSON.parse(cleanJson) as { questions?: Array<Record<string, unknown>> };
    const rawList = Array.isArray(parsedObj) ? parsedObj : parsedObj.questions || [];
    parsedQuestions = rawList.map((q, idx) => {
      const qType = (q.questionType as GeneratedQuestionDraft["questionType"]) || "mcq";
      const qText = String(q.questionText || "").trim();
      const rawLang = typeof q.codeLanguage === "string" ? q.codeLanguage : null;
      const isCodeOrSql = qType === "coding" || qType === "sql";
      const resolvedLang: StudioLanguage | undefined = isCodeOrSql
        ? qType === "sql"
          ? "sql"
          : courseCompilerLang ||
            normalizeCompilerLanguage(rawLang) ||
            inferStudioLanguage(qText, "c")
        : undefined;

      const parsedCases = parseCodingTestCases(q.testCases);
      const sampleStdin =
        q.sampleStdin !== undefined
          ? String(q.sampleStdin ?? "")
          : parsedCases[0]?.stdin ?? "";
      const expectedOutput =
        q.expectedOutput !== undefined
          ? String(q.expectedOutput ?? "")
          : parsedCases[0]?.expectedOutput ?? "";

      const finalCases: CompilerTestCaseSpec[] | undefined = isCodeOrSql
        ? parsedCases.length > 0
          ? parsedCases
          : sampleStdin || expectedOutput
            ? [{ name: "Sample 1", stdin: sampleStdin, expectedOutput }]
            : []
        : undefined;

      return {
        tempId: `ai-${Date.now()}-${idx}`,
        questionType: qType,
        difficulty: (q.difficulty as GeneratedQuestionDraft["difficulty"]) || "medium",
        questionText: qText,
        marks: Number(q.marks) > 0 ? Number(q.marks) : 1,
        negativeMarks: Number(q.negativeMarks) >= 0 ? Number(q.negativeMarks) : 0,
        options: Array.isArray(q.options)
          ? q.options.map((o: Record<string, unknown>, oIdx: number) => ({
              optionLabel: String(o.optionLabel || String.fromCharCode(65 + oIdx)),
              optionText: String(o.optionText || ""),
              isCorrect: Boolean(o.isCorrect),
            }))
          : [],
        correctAnswer: String(q.correctAnswer || ""),
        explanation: String(q.explanation || ""),
        topicHint: q.topicHint ? String(q.topicHint) : undefined,
        ...(isCodeOrSql
          ? {
              codeLanguage: resolvedLang,
              codeSnippet: typeof q.codeSnippet === "string" ? q.codeSnippet : undefined,
              sampleStdin,
              expectedOutput,
              testCases: finalCases,
            }
          : {}),
        reviewStatus: "pending",
      };
    });
  } catch {
    return NextResponse.json(
      { error: "AI returned malformed JSON. Please retry with cleaner source text." },
      { status: 502 }
    );
  }

  const { data: job, error: insertErr } = await db
    .from("ai_generation_jobs")
    .insert({
      created_by: auth.ctx.userId,
      course_id: d.courseId,
      subject_id: d.subjectId,
      chapter_id: d.chapterId || null,
      source_file_name: d.sourceFileName || "Source Material",
      source_mime_type: d.sourceMimeType || null,
      extracted_text: d.extractedText.slice(0, 100000),
      extraction_method: d.extractionMethod,
      generation_config: d,
      generated_questions: parsedQuestions,
      provider: aiResult.provider,
      model: aiResult.model,
      status: "review_pending",
    })
    .select("*")
    .single();

  if (insertErr) return NextResponse.json({ error: insertErr.message }, { status: 400 });

  await logAuditEvent({
    actorUserId: auth.ctx.userId,
    actorRole: "admin",
    action: "ai.paper_generated",
    entityType: "ai_generation_job",
    entityId: job.id,
    metadata: { count: parsedQuestions.length, provider: aiResult.provider },
  });

  return NextResponse.json({
    ok: true,
    aiConfigured: true,
    pythonPreprocessed: preparedAttachment?.preprocessedByPython ?? false,
    job,
  });
}

const reviewActionSchema = z.object({
  jobId: z.string().uuid(),
  approvedQuestions: z
    .array(
      z.object({
        tempId: z.string(),
        questionType: z.enum([
          "mcq",
          "multi_select",
          "true_false",
          "fill_blank",
          "short_answer",
          "long_answer",
          "coding",
          "sql",
          "image_based",
        ]),
        difficulty: z.enum(["easy", "medium", "hard"]),
        questionText: z.string().min(3),
        marks: z.number().positive(),
        negativeMarks: z.number().min(0),
        correctAnswer: z.string().optional().nullable(),
        explanation: z.string().optional().nullable(),
        options: z
          .array(
            z.object({
              optionLabel: z.string(),
              optionText: z.string(),
              isCorrect: z.boolean(),
            })
          )
          .optional(),
      })
    )
    .min(1),
  rejectedCount: z.number().int().min(0).default(0),
  updatedDrafts: z.array(z.any()).optional(),
});

export async function PATCH(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = reviewActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Provide at least one approved question to commit to the Question Bank." },
      { status: 400 }
    );
  }

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  const { data: job } = await db
    .from("ai_generation_jobs")
    .select("*")
    .eq("id", parsed.data.jobId)
    .single();

  if (!job || !job.course_id || !job.subject_id) {
    return NextResponse.json({ error: "AI job or linked course/subject not found." }, { status: 404 });
  }

  const createdIds: string[] = [];
  for (const item of parsed.data.approvedQuestions) {
    const { data: inserted } = await db
      .from("questions")
      .insert({
        course_id: job.course_id,
        subject_id: job.subject_id,
        chapter_id: job.chapter_id,
        question_type: item.questionType,
        difficulty: item.difficulty,
        question_text: item.questionText,
        marks: item.marks,
        negative_marks: item.negativeMarks,
        correct_answer: item.correctAnswer || null,
        explanation: item.explanation || null,
        source: job.provider === "none" ? "ai_extracted" : "ai_generated",
        ai_job_id: job.id,
        is_verified: true,
        status: "published",
        created_by: auth.ctx.userId,
      })
      .select("id")
      .single();

    if (inserted) {
      createdIds.push(inserted.id);
      if (item.options && item.options.length > 0) {
        await db.from("question_options").insert(
          item.options.map((o, idx) => ({
            question_id: inserted.id,
            option_label: o.optionLabel,
            option_text: o.optionText,
            is_correct: o.isCorrect,
            order_index: idx,
          }))
        );
      }
    }
  }

  await db
    .from("ai_generation_jobs")
    .update({
      approved_count: (job.approved_count ?? 0) + createdIds.length,
      rejected_count: parsed.data.rejectedCount,
      ...(parsed.data.updatedDrafts ? { generated_questions: parsed.data.updatedDrafts } : {}),
      status: "completed",
    })
    .eq("id", job.id);

  await logAuditEvent({
    actorUserId: auth.ctx.userId,
    actorRole: "admin",
    action: "ai.questions_approved",
    entityType: "ai_generation_job",
    entityId: job.id,
    metadata: { savedCount: createdIds.length },
  });

  return NextResponse.json({ ok: true, savedCount: createdIds.length, questionIds: createdIds });
}
