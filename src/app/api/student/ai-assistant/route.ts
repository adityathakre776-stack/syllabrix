import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiAuthContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  createAiStreamResponse,
  generateWithAi,
  getAiProviderStatus,
} from "@/lib/ai/provider";
import { recordStudentLearningActivity } from "@/lib/gamification";

const messageSchema = z.object({
  conversationId: z.string().uuid().optional().nullable(),
  courseId: z.string().uuid().optional().nullable(),
  assignmentId: z.string().uuid().optional().nullable(),
  prompt: z.string().trim().min(1).max(16000),
  mode: z
    .enum(["general", "step_by_step", "code_explain", "practice_mcqs", "revision_notes"])
    .default("general"),
  reasoningMode: z.enum(["fast", "deep"]).default("fast"),
  stream: z.boolean().default(true),
  attachmentName: z.string().max(200).optional().nullable(),
  attachmentType: z.string().max(120).optional().nullable(),
  extractedAttachmentText: z.string().max(25000).optional().nullable(),
  imageBase64: z.string().optional().nullable(),
});

export async function GET(request: Request) {
  const auth = await getApiAuthContext("student");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { searchParams } = new URL(request.url);
  const conversationId = searchParams.get("conversationId");
  const supabase = await createClient();

  const [{ data: conversations }, { data: enrollments }, { data: assignments }, { data: submissions }] =
    await Promise.all([
      supabase
        .from("ai_conversations")
        .select("id, title, course_id, updated_at")
        .eq("user_id", auth.ctx.userId)
        .order("updated_at", { ascending: false })
        .limit(30),
      supabase
        .from("enrollments")
        .select("courses(id, code, title)")
        .eq("student_id", auth.ctx.student.id),
      supabase
        .from("assignments")
        .select("id, title, description, instructions, due_at, max_marks, course_id, courses(code, title)")
        .is("deleted_at", null)
        .eq("status", "published")
        .order("due_at", { ascending: true })
        .limit(20),
      supabase
        .from("assignment_submissions")
        .select("assignment_id, status, marks_obtained")
        .eq("student_id", auth.ctx.student.id),
    ]);

  const subMap = new Map(
    (submissions ?? []).map((s) => [s.assignment_id, { status: s.status, marks: s.marks_obtained }])
  );
  const courseMap = new Map<string, { id: string; code: string; title: string }>();
  (enrollments ?? []).forEach((e) => {
    const c = e.courses as unknown as { id: string; code: string; title: string } | null;
    if (c && !courseMap.has(c.id)) courseMap.set(c.id, c);
  });

  let messages: Array<Record<string, unknown>> = [];
  if (conversationId) {
    const { data: msgs } = await supabase
      .from("ai_messages")
      .select("*")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true });
    messages = msgs ?? [];
  }

  return NextResponse.json({
    aiStatus: getAiProviderStatus(),
    conversations: conversations ?? [],
    courses: Array.from(courseMap.values()),
    assignments: (assignments ?? []).map((a) => {
      const sub = subMap.get(a.id);
      return {
        ...a,
        submissionStatus: sub?.status ?? "pending",
        marksObtained: sub?.marks ?? null,
      };
    }),
    messages,
  });
}

export async function POST(request: Request) {
  const auth = await getApiAuthContext("student");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = messageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Please enter a valid question." }, { status: 400 });
  }

  const status = getAiProviderStatus();
  if (!status.configured) {
    return NextResponse.json(
      {
        configured: false,
        error:
          status.reason ||
          "AI Study Assistant is unavailable because no AI provider API key is configured on the server.",
      },
      { status: 503 }
    );
  }

  const supabase = await createClient();

  // Gather relational student academic context (enrolled courses + focused/active assignments)
  let resolvedCourseId = parsed.data.courseId || null;
  let focusedAssignmentSummary = "";
  if (parsed.data.assignmentId) {
    const [{ data: asg }, { data: asgSub }] = await Promise.all([
      supabase
        .from("assignments")
        .select("id, title, description, instructions, due_at, max_marks, course_id, courses(code, title)")
        .eq("id", parsed.data.assignmentId)
        .is("deleted_at", null)
        .maybeSingle(),
      supabase
        .from("assignment_submissions")
        .select("status, submission_text, marks_obtained, feedback")
        .eq("assignment_id", parsed.data.assignmentId)
        .eq("student_id", auth.ctx.student.id)
        .maybeSingle(),
    ]);

    if (asg) {
      if (!resolvedCourseId) resolvedCourseId = asg.course_id;
      const crs = asg.courses as unknown as { code: string; title: string } | null;
      focusedAssignmentSummary = [
        `Focused Assignment: "${asg.title}" (${crs?.code || ""} ${crs?.title || ""})`,
        `Max Marks: ${asg.max_marks} | Due: ${new Date(asg.due_at).toLocaleString()}`,
        asg.description ? `Description: ${asg.description}` : "",
        asg.instructions ? `Instructions / Problems:\n${asg.instructions.slice(0, 3500)}` : "",
        asgSub
          ? `Student Status: ${asgSub.status}${asgSub.marks_obtained !== null ? ` (${asgSub.marks_obtained}/${asg.max_marks})` : ""}${asgSub.feedback ? ` | Teacher Feedback: ${asgSub.feedback}` : ""}${asgSub.submission_text ? `\nStudent Draft:\n${asgSub.submission_text.slice(0, 1200)}` : ""}`
          : "Student Status: Pending submission",
      ]
        .filter(Boolean)
        .join("\n");
    }
  }

  const [{ data: enrollments }, { data: recentAssignments }] = await Promise.all([
    supabase
      .from("enrollments")
      .select("courses(id, code, title)")
      .eq("student_id", auth.ctx.student.id),
    supabase
      .from("assignments")
      .select("title, due_at, max_marks, courses(code)")
      .is("deleted_at", null)
      .eq("status", "published")
      .order("due_at", { ascending: true })
      .limit(5),
  ]);

  const enrolledList = (enrollments ?? [])
    .map((e) => e.courses as unknown as { id: string; code: string; title: string } | null)
    .filter((c): c is { id: string; code: string; title: string } => Boolean(c))
    .map((c) => `${c.code} (${c.title})`);

  const activeAsgList = (recentAssignments ?? []).map((a) => {
    const crs = a.courses as unknown as { code: string } | null;
    return `- ${a.title} [${crs?.code || "Course"}, ${a.max_marks}m, due ${new Date(a.due_at).toLocaleDateString()}]`;
  });

  const relationalContextBlock = [
    `Student: ${auth.ctx.fullName} (${auth.ctx.student.student_id_code})`,
    enrolledList.length > 0 ? `Enrolled Courses: ${enrolledList.join(", ")}` : "",
    activeAsgList.length > 0 ? `Assigned Work:\n${activeAsgList.join("\n")}` : "",
    focusedAssignmentSummary ? `\n${focusedAssignmentSummary}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  let convId = parsed.data.conversationId || null;

  if (!convId) {
    const { data: createdConv, error: convErr } = await supabase
      .from("ai_conversations")
      .insert({
        user_id: auth.ctx.userId,
        course_id: resolvedCourseId,
        title: parsed.data.prompt.slice(0, 60),
      })
      .select("id")
      .single();

    if (convErr || !createdConv) {
      return NextResponse.json({ error: "Could not start conversation." }, { status: 500 });
    }
    convId = createdConv.id;
  }

  const { data: history } = await supabase
    .from("ai_messages")
    .select("role, content")
    .eq("conversation_id", convId)
    .order("created_at", { ascending: false })
    .limit(8);

  const modeInstruction = {
    general:
      "Provide a clear, direct, accurate answer with concise explanations and examples where helpful.",
    step_by_step:
      "Solve step-by-step with clear formulas, intermediate steps, and final verification.",
    code_explain:
      "Debug or explain the code/SQL clearly. Show fixed clean code blocks, explain bugs or time/space complexity, and give edge cases.",
    practice_mcqs:
      "Generate 5 crisp MCQs on this topic with A/B/C/D options, and clearly list the answer key and brief explanations at the end.",
    revision_notes:
      "Produce ultra-clean bulleted revision notes with key syntax, definitions, and takeaways.",
  }[parsed.data.mode];

  const contextText = (history ?? [])
    .reverse()
    .map((m) => `${m.role === "user" ? "Student" : "Tutor"}: ${m.content}`)
    .join("\n\n");

  const attachmentContext = parsed.data.extractedAttachmentText
    ? `\n\n[Attached File: ${parsed.data.attachmentName || "document"}]\n${parsed.data.extractedAttachmentText.slice(0, 12000)}`
    : "";

  const systemPrompt = `You are SYLLABRIX AI Tutor — a fast, friendly, ChatGPT-grade academic & programming mentor helping with C, C++, Python, Java, Web Dev, SQL, DSA, Math, and Science.
${modeInstruction}
Format answers clearly using clean Markdown headings (##, ###), crisp bulleted/numbered lists, callout tips (> Tip: ...), and fenced code blocks with language tags (\`\`\`c, \`\`\`cpp, \`\`\`python, \`\`\`sql, etc.). Avoid messy raw symbols or overly dense walls of text.
${relationalContextBlock ? `\n[Student Academic Context]\n${relationalContextBlock}` : ""}`;

  const userPrompt = `${contextText ? `Previous Messages:\n${contextText}\n\n` : ""}Student Prompt:\n${parsed.data.prompt}${attachmentContext}`;
  const reasoningEffort = parsed.data.reasoningMode === "deep" ? "medium" : "none";
  const attachment =
    parsed.data.imageBase64 && parsed.data.attachmentType?.startsWith("image/")
      ? {
          base64Data: parsed.data.imageBase64,
          mimeType: parsed.data.attachmentType,
        }
      : undefined;

  if (!parsed.data.stream) {
    const aiRes = await generateWithAi({
      userId: auth.ctx.userId,
      role: "student",
      feature: "study_assistant",
      systemPrompt,
      userPrompt,
      reasoningEffort,
      attachment,
    });

    if (!aiRes.ok) {
      return NextResponse.json(
        { error: aiRes.error || "AI tutor error." },
        { status: aiRes.configured ? 502 : 503 }
      );
    }

    await supabase.from("ai_messages").insert([
      {
        conversation_id: convId,
        role: "user",
        content: parsed.data.prompt,
        attachment_name: parsed.data.attachmentName || null,
        attachment_type: parsed.data.attachmentType || null,
      },
      {
        conversation_id: convId,
        role: "assistant",
        content: aiRes.text,
        provider: aiRes.provider,
        model: aiRes.model,
      },
    ]);
    await recordStudentLearningActivity(auth.ctx.student.id, 10);

    return NextResponse.json({
      ok: true,
      conversationId: convId,
      reply: aiRes.text,
      provider: aiRes.provider,
      model: aiRes.model,
    });
  }

  // Save user prompt immediately so conversation order is deterministic
  await supabase.from("ai_messages").insert({
    conversation_id: convId,
    role: "user",
    content: parsed.data.prompt,
    attachment_name: parsed.data.attachmentName || null,
    attachment_type: parsed.data.attachmentType || null,
  });

  const streamInit = await createAiStreamResponse({
    userId: auth.ctx.userId,
    role: "student",
    feature: "study_assistant",
    systemPrompt,
    userPrompt,
    reasoningEffort,
    attachment,
    onFinished: async (fullText) => {
      await supabase.from("ai_messages").insert({
        conversation_id: convId!,
        role: "assistant",
        content: fullText,
        provider: status.provider,
        model: status.model,
      });
      await supabase
        .from("ai_conversations")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", convId!);
      await recordStudentLearningActivity(auth.ctx.student.id, 10);
    },
  });

  if (!streamInit.ok || !streamInit.response) {
    return NextResponse.json(
      { error: streamInit.error || "AI tutor error." },
      { status: streamInit.configured ? 502 : 503 }
    );
  }

  // Prepend conversationId metadata frame before AI tokens stream
  const encoder = new TextEncoder();
  const upstreamReader = streamInit.response.body!.getReader();
  const wrapped = new ReadableStream({
    async start(controller) {
      controller.enqueue(
        encoder.encode(
          `data: ${JSON.stringify({
            meta: {
              conversationId: convId,
              provider: streamInit.provider,
              model: streamInit.model,
            },
          })}\n\n`
        )
      );
      try {
        while (true) {
          const { done, value } = await upstreamReader.read();
          if (done) break;
          controller.enqueue(value);
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(wrapped, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

export async function DELETE(request: Request) {
  const auth = await getApiAuthContext("student");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("conversationId");
  const supabase = await createClient();

  if (id) {
    await supabase
      .from("ai_conversations")
      .delete()
      .eq("id", id)
      .eq("user_id", auth.ctx.userId);
  }
  return NextResponse.json({ ok: true });
}
