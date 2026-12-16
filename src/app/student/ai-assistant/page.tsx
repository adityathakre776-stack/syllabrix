"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  Bot,
  Code2,
  FileUp,
  Loader2,
  MessageSquarePlus,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { getCurrentTimestamp } from "@/lib/utils";
import { extractDocumentContent } from "@/lib/extractors/client-extract";
import { RichAiResponse } from "@/components/ai/rich-ai-response";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

interface ConversationItem {
  id: string;
  title: string;
  course_id?: string | null;
  updated_at: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  attachment_name?: string | null;
}

interface AssignmentContextItem {
  id: string;
  title: string;
  course_id: string;
  due_at: string;
  max_marks: number;
  submissionStatus: string;
  courses?: { code: string; title: string } | null;
}

type TutorMode =
  | "general"
  | "code_explain"
  | "step_by_step"
  | "practice_mcqs"
  | "revision_notes";

const QUICK_STARTERS = [
  {
    label: "Fix C Pointer Bug",
    mode: "code_explain" as TutorMode,
    prompt: "Explain dangling pointers vs NULL pointers in C with a short example and common bugs.",
  },
  {
    label: "Solve C++ Time Complexity",
    mode: "step_by_step" as TutorMode,
    prompt: "Analyze the time & space complexity of Merge Sort step by step with recurrence relation.",
  },
  {
    label: "React / Web Dev Doubt",
    mode: "code_explain" as TutorMode,
    prompt: "Compare async/await error handling vs Promise.all in JavaScript with clean code examples.",
  },
  {
    label: "5 Quick Practice MCQs",
    mode: "practice_mcqs" as TutorMode,
    prompt: "Give me 5 medium-difficulty MCQs on Arrays, Strings, and Pointers with answers at the end.",
  },
];

function AiQuerySync({
  onSelectAssignment,
}: {
  onSelectAssignment: (assignmentId: string) => void;
}) {
  const sp = useSearchParams();
  const assignmentParam = sp.get("assignmentId");

  useEffect(() => {
    if (assignmentParam) {
      onSelectAssignment(assignmentParam);
    }
  }, [assignmentParam, onSelectAssignment]);

  return null;
}

export default function StudentAiAssistantPage() {
  const router = useRouter();
  const [aiStatus, setAiStatus] = useState<{
    configured: boolean;
    provider: string | null;
    model: string | null;
    reason?: string;
  } | null>(null);
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [assignments, setAssignments] = useState<AssignmentContextItem[]>([]);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>("none");

  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [prompt, setPrompt] = useState("");
  const [mode, setMode] = useState<TutorMode>("general");
  const [sending, setSending] = useState(false);

  const [attachment, setAttachment] = useState<{
    name: string;
    type: string;
    extractedText: string;
    imageBase64?: string;
  } | null>(null);
  const [extracting, setExtracting] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  async function refreshConversations(selectedId?: string | null) {
    const url = selectedId
      ? `/api/student/ai-assistant?conversationId=${selectedId}`
      : "/api/student/ai-assistant";
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return;
    const d = await res.json();
    setAiStatus(d.aiStatus ?? null);
    setConversations(d.conversations ?? []);
    if (d.assignments) setAssignments(d.assignments);
    if (selectedId) {
      setMessages(d.messages ?? []);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/student/ai-assistant", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (!active || !d) return;
        setAiStatus(d.aiStatus ?? null);
        setConversations(d.conversations ?? []);
        setAssignments(d.assignments ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, sending]);

  function openCodeInCompiler(code: string, language: string) {
    try {
      sessionStorage.setItem(
        "syllabrix_compiler_seed",
        JSON.stringify({ code, language })
      );
    } catch {
      // ignore storage failure
    }
    router.push("/student/compiler?from=ai");
  }

  async function selectConversation(id: string) {
    setActiveId(id);
    await refreshConversations(id);
  }

  async function handleDeleteConv(id: string) {
    await fetch(`/api/student/ai-assistant?conversationId=${id}`, { method: "DELETE" });
    if (activeId === id) {
      setActiveId(null);
      setMessages([]);
    }
    refreshConversations();
  }

  async function handleFileUpload(file: File) {
    setExtracting(true);
    try {
      let imageBase64: string | undefined;
      if (file.type.startsWith("image/")) {
        imageBase64 = await new Promise<string | undefined>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => {
            const raw = String(reader.result || "");
            resolve(raw.split(",")[1]);
          };
          reader.onerror = () => resolve(undefined);
          reader.readAsDataURL(file);
        });
      }
      const res = await extractDocumentContent(file);
      setAttachment({
        name: file.name,
        type: file.type,
        extractedText: res.text,
        imageBase64,
      });
      toast.success(`Attached "${file.name}" cleanly.`);
    } catch {
      toast.error("Could not extract file contents.");
    } finally {
      setExtracting(false);
    }
  }

  async function sendPrompt(customText?: string, customMode?: TutorMode) {
    const textToSend = (customText ?? prompt).trim();
    if (!textToSend || sending) return;

    const chosenMode = customMode ?? mode;
    const stamp = getCurrentTimestamp();
    const userMsgId = `tmp-u-${stamp}`;
    const botMsgId = `tmp-a-${stamp}`;

    const optimisticUser: ChatMessage = {
      id: userMsgId,
      role: "user",
      content: textToSend,
      attachment_name: attachment?.name ?? null,
    };
    const optimisticBot: ChatMessage = {
      id: botMsgId,
      role: "assistant",
      content: "",
    };

    const currentAttachment = attachment;
    setMessages((prev) => [...prev, optimisticUser, optimisticBot]);
    if (!customText) setPrompt("");
    setAttachment(null);
    setSending(true);

    try {
      const activeAsg =
        selectedAssignmentId !== "none"
          ? assignments.find((a) => a.id === selectedAssignmentId)
          : null;

      const res = await fetch("/api/student/ai-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: activeId,
          courseId: activeAsg?.course_id || null,
          assignmentId: selectedAssignmentId !== "none" ? selectedAssignmentId : null,
          prompt: textToSend,
          mode: chosenMode,
          reasoningMode: "fast",
          stream: true,
          attachmentName: currentAttachment?.name,
          attachmentType: currentAttachment?.type,
          extractedAttachmentText: currentAttachment?.extractedText,
          imageBase64: currentAttachment?.imageBase64,
        }),
      });

      if (!res.ok || !res.body) {
        const errData = await res.json().catch(() => ({}));
        toast.error(errData.error || "AI tutor failed to respond.");
        setMessages((prev) => prev.filter((m) => m.id !== userMsgId && m.id !== botMsgId));
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let resolvedConvId = activeId;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() ?? "";

        for (const frame of lines) {
          const dataLine = frame
            .split("\n")
            .find((l) => l.startsWith("data:"));
          if (!dataLine) continue;
          try {
            const payload = JSON.parse(dataLine.slice(5).trim()) as {
              meta?: { conversationId?: string; provider?: string; model?: string };
              delta?: string;
              done?: boolean;
              error?: string;
            };
            if (payload.meta?.conversationId) {
              resolvedConvId = payload.meta.conversationId;
              setActiveId(resolvedConvId);
            }
            if (payload.delta) {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === botMsgId ? { ...m, content: m.content + payload.delta } : m
                )
              );
            }
            if (payload.error) {
              toast.error(payload.error);
            }
          } catch {
            // Skip malformed SSE chunk
          }
        }
      }

      if (resolvedConvId) {
        refreshConversations(null);
      }
    } catch {
      toast.error("Streaming connection interrupted.");
    } finally {
      setSending(false);
    }
  }

  const focusedAssignment =
    selectedAssignmentId !== "none"
      ? assignments.find((a) => a.id === selectedAssignmentId) || null
      : null;

  const handleAssignmentParam = useCallback((id: string) => {
    setSelectedAssignmentId(id);
  }, []);

  return (
    <div className="space-y-4 syllabrix-fade-up">
      <Suspense fallback={null}>
        <AiQuerySync onSelectAssignment={handleAssignmentParam} />
      </Suspense>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Bot className="size-6 text-indigo-600" />
            AI Code &amp; Doubt Solver
          </h1>
          <p className="text-sm text-muted-foreground">
            Instant answers for your assignments, coding doubts, screenshots, and exam prep.
          </p>
        </div>

        {assignments.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <Select value={selectedAssignmentId} onValueChange={setSelectedAssignmentId}>
              <SelectTrigger className="h-9 w-64 text-xs bg-card">
                <SelectValue placeholder="Link an Assignment (Optional)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">General Doubt (No Assignment)</SelectItem>
                {assignments.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.title} ({a.submissionStatus})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {focusedAssignment ? (
              <Button
                type="button"
                size="sm"
                variant="violet"
                className="h-9 text-xs"
                disabled={sending}
                onClick={() =>
                  sendPrompt(
                    `Break down the assignment "${focusedAssignment.title}" step by step, explain the core concepts needed, and outline a clean approach or starter solution.`,
                    "step_by_step"
                  )
                }
              >
                <Sparkles className="size-3.5" />
                Guide Me On Assignment
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Conversation History */}
        <Card className="flex h-[calc(100vh-17rem)] min-h-[460px] flex-col p-3 lg:col-span-3">
          <Button
            variant="violet"
            size="sm"
            className="mb-3 w-full"
            onClick={() => {
              setActiveId(null);
              setMessages([]);
            }}
          >
            <MessageSquarePlus className="size-4" />
            New Chat
          </Button>
          <div className="flex-1 space-y-1 overflow-y-auto pr-1">
            {conversations.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                Your doubt, assignment &amp; code threads will appear here.
              </p>
            ) : (
              conversations.map((c) => (
                <div
                  key={c.id}
                  className={`group flex items-center justify-between rounded-xl px-3 py-2 text-xs transition-colors ${
                    activeId === c.id
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-secondary text-foreground"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectConversation(c.id)}
                    className="min-w-0 flex-1 truncate text-left font-medium cursor-pointer"
                  >
                    {c.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteConv(c.id)}
                    aria-label="Delete thread"
                    className="ml-2 opacity-60 hover:opacity-100 cursor-pointer"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Main Chat Panel */}
        <Card className="flex h-[calc(100vh-17rem)] min-h-[460px] flex-col overflow-hidden lg:col-span-9">
          {/* Mode Selector Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary/30 px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["general", "Ask Anything"],
                  ["code_explain", "Code Debugger"],
                  ["step_by_step", "Step-by-Step"],
                  ["practice_mcqs", "Practice MCQs"],
                  ["revision_notes", "Revision Notes"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setMode(k)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    mode === k
                      ? "bg-indigo-600 text-white"
                      : "bg-background text-muted-foreground hover:bg-secondary hover:text-foreground"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {focusedAssignment ? (
              <Badge variant="violet" className="text-[11px]">
                Linked: {focusedAssignment.title}
              </Badge>
            ) : null}
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center space-y-6 py-8 text-center">
                <div className="flex size-14 items-center justify-center rounded-2xl bg-indigo-600/10 text-indigo-600 dark:text-indigo-400">
                  <Code2 className="size-7" />
                </div>
                <div className="max-w-md space-y-1.5">
                  <h2 className="text-lg font-bold">Instant Coding &amp; Assignment Tutor</h2>
                  <p className="text-xs text-muted-foreground">
                    Link an assignment above or ask any doubt cleanly. AI code snippets include one-click launch into our real-time Compiler &amp; Debugger.
                  </p>
                </div>
                <div className="grid w-full max-w-2xl gap-2.5 sm:grid-cols-2">
                  {QUICK_STARTERS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => sendPrompt(item.prompt, item.mode)}
                      disabled={sending}
                      className="rounded-xl border border-border bg-background p-3.5 text-left text-xs transition-all hover:-translate-y-0.5 hover:border-indigo-400 hover:shadow-xs cursor-pointer"
                    >
                      <p className="font-semibold text-indigo-700 dark:text-indigo-300">
                        {item.label}
                      </p>
                      <p className="mt-1 line-clamp-2 text-muted-foreground">{item.prompt}</p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[90%] rounded-2xl px-4 py-3.5 shadow-xs ${
                      m.role === "user"
                        ? "bg-gradient-to-br from-blue-700 to-indigo-700 text-white"
                        : "border border-border/80 bg-card text-foreground"
                    }`}
                  >
                    {m.attachment_name ? (
                      <Badge variant="secondary" className="mb-2 text-[10px]">
                        Attached: {m.attachment_name}
                      </Badge>
                    ) : null}
                    {m.content ? (
                      <RichAiResponse
                        content={m.content}
                        isUser={m.role === "user"}
                        onRunInCompiler={openCodeInCompiler}
                      />
                    ) : (
                      <span className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Loader2 className="size-3.5 animate-spin" /> Thinking…
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
            <div ref={endRef} />
          </div>

          {/* Attachment preview & Input composer */}
          <div className="border-t border-border bg-card p-3 sm:p-4">
            {attachment ? (
              <div className="mb-2 flex items-center justify-between rounded-lg border border-indigo-300 bg-indigo-50/70 px-3 py-1.5 text-xs dark:border-indigo-500/30 dark:bg-indigo-500/10">
                <span className="truncate font-medium">Attached: {attachment.name}</span>
                <button
                  type="button"
                  onClick={() => setAttachment(null)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ) : null}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendPrompt();
              }}
              className="flex items-end gap-2"
            >
              <label className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border bg-background hover:bg-secondary">
                {extracting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <FileUp className="size-4" />
                )}
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.txt,.c,.cpp,.js,.ts,.py,.sql"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFileUpload(f);
                  }}
                />
              </label>

              <Textarea
                rows={2}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendPrompt();
                  }
                }}
                placeholder={
                  focusedAssignment
                    ? `Ask anything about "${focusedAssignment.title}"...`
                    : "Ask a doubt, paste code to debug, or upload a screenshot (Enter to send)..."
                }
                className="min-h-[44px] max-h-36 flex-1 resize-none"
              />

              <Button
                type="submit"
                variant="violet"
                className="h-10 shrink-0 px-4"
                disabled={sending || extracting || !prompt.trim() || !aiStatus?.configured}
              >
                {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              </Button>
            </form>
          </div>
        </Card>
      </div>
    </div>
  );
}
