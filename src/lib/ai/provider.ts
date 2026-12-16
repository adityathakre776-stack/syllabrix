import "server-only";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { checkRateLimit } from "@/lib/rate-limit";

export type AiFeature =
  | "paper_generator"
  | "study_assistant"
  | "ocr_extraction"
  | "practice_generation";

export interface AiProviderStatus {
  configured: boolean;
  provider: "gemini" | "openai" | "openrouter" | null;
  model: string | null;
  reason?: string;
}

export interface AiCallOptions {
  userId: string;
  role: "admin" | "student";
  feature: AiFeature;
  systemPrompt: string;
  userPrompt: string;
  jsonMode?: boolean;
  reasoningEffort?: "none" | "low" | "medium";
  attachment?: {
    mimeType: string;
    base64Data: string;
  };
  temperature?: number;
}

export interface AiCallResult {
  ok: boolean;
  configured: boolean;
  text: string;
  provider: string;
  model: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  error?: string;
}

export function getAiProviderStatus(): AiProviderStatus {
  const preferred = (process.env.AI_PROVIDER || "auto").toLowerCase();
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY?.trim());

  if (preferred === "gemini") {
    return hasGemini
      ? {
          configured: true,
          provider: "gemini",
          model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
        }
      : {
          configured: false,
          provider: null,
          model: null,
          reason: "AI_PROVIDER is set to 'gemini' but GEMINI_API_KEY is missing.",
        };
  }

  const isOpenRouter = (process.env.OPENAI_BASE_URL || "").includes("openrouter.ai");
  const compatibleProvider =
    preferred === "openrouter" || isOpenRouter ? "openrouter" : "openai";

  if (preferred === "openai" || preferred === "groq" || preferred === "openrouter") {
    return hasOpenAI
      ? {
          configured: true,
          provider: compatibleProvider,
          model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        }
      : {
          configured: false,
          provider: null,
          model: null,
          reason: `AI_PROVIDER is set to '${preferred}' but OPENAI_API_KEY is missing.`,
        };
  }

  if (hasGemini) {
    return {
      configured: true,
      provider: "gemini",
      model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
    };
  }

  if (hasOpenAI) {
    return {
      configured: true,
      provider: compatibleProvider,
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
    };
  }

  return {
    configured: false,
    provider: null,
    model: null,
    reason:
      "No AI provider key configured. Set GEMINI_API_KEY or OPENAI_API_KEY in server environment variables.",
  };
}

async function enforceQuotaAndLog(
  userId: string,
  role: "admin" | "student",
  feature: AiFeature
): Promise<{ allowed: boolean; error?: string }> {
  const rl = checkRateLimit(`ai:${userId}`, role === "admin" ? 30 : 12, 60_000);
  if (!rl.allowed) {
    return {
      allowed: false,
      error: "Rate limit exceeded. Please wait a minute before sending another AI request.",
    };
  }

  if (!hasAdminSecretKey()) return { allowed: true };

  const admin = createAdminClient();
  const settingKey =
    role === "admin" ? "ai_daily_admin_quota" : "ai_daily_student_quota";
  const { data: settingRow } = await admin
    .from("system_settings")
    .select("value")
    .eq("key", settingKey)
    .maybeSingle();

  const dailyLimit =
    typeof settingRow?.value === "number"
      ? settingRow.value
      : role === "admin"
        ? 200
        : 30;

  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);

  const { count } = await admin
    .from("ai_usage_logs")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("status", "success")
    .gte("created_at", dayStart.toISOString());

  if ((count ?? 0) >= dailyLimit) {
    await admin.from("ai_usage_logs").insert({
      user_id: userId,
      feature,
      provider: "quota",
      model: "daily-guard",
      status: "rate_limited",
      error_message: `Daily quota (${dailyLimit}) reached`,
    });
    return {
      allowed: false,
      error: `Daily AI request quota (${dailyLimit}) reached. Try again tomorrow.`,
    };
  }

  return { allowed: true };
}

async function logAiUsage(params: {
  userId: string;
  feature: AiFeature;
  provider: string;
  model: string;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  status: "success" | "rate_limited" | "error" | "unconfigured";
  errorMessage?: string;
}) {
  if (!hasAdminSecretKey()) return;
  try {
    const admin = createAdminClient();
    await admin.from("ai_usage_logs").insert({
      user_id: params.userId,
      feature: params.feature,
      provider: params.provider,
      model: params.model,
      prompt_tokens: params.promptTokens ?? 0,
      completion_tokens: params.completionTokens ?? 0,
      total_tokens: params.totalTokens ?? 0,
      status: params.status,
      error_message: params.errorMessage ?? null,
    });
  } catch {
    // Non-blocking usage logging
  }
}

export async function generateWithAi(options: AiCallOptions): Promise<AiCallResult> {
  const status = getAiProviderStatus();

  if (!status.configured || !status.provider || !status.model) {
    await logAiUsage({
      userId: options.userId,
      feature: options.feature,
      provider: "none",
      model: "none",
      status: "unconfigured",
      errorMessage: status.reason,
    });
    return {
      ok: false,
      configured: false,
      text: "",
      provider: "none",
      model: "none",
      error: status.reason || "AI provider is not configured.",
    };
  }

  const quota = await enforceQuotaAndLog(options.userId, options.role, options.feature);
  if (!quota.allowed) {
    return {
      ok: false,
      configured: true,
      text: "",
      provider: status.provider,
      model: status.model,
      error: quota.error,
    };
  }

  try {
    if (status.provider === "gemini") {
      const apiKey = process.env.GEMINI_API_KEY!.trim();
      const parts: Array<Record<string, unknown>> = [{ text: options.userPrompt }];
      if (options.attachment) {
        parts.push({
          inlineData: {
            mimeType: options.attachment.mimeType,
            data: options.attachment.base64Data,
          },
        });
      }

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          status.model
        )}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: options.systemPrompt }],
            },
            contents: [{ role: "user", parts }],
            generationConfig: {
              temperature: options.temperature ?? (options.jsonMode ? 0.2 : 0.5),
              ...(options.jsonMode ? { responseMimeType: "application/json" } : {}),
            },
          }),
        }
      );

      const json = await response.json();
      if (!response.ok) {
        const msg = json?.error?.message || `Gemini API returned ${response.status}`;
        await logAiUsage({
          userId: options.userId,
          feature: options.feature,
          provider: "gemini",
          model: status.model,
          status: "error",
          errorMessage: msg,
        });
        return {
          ok: false,
          configured: true,
          text: "",
          provider: "gemini",
          model: status.model,
          error: msg,
        };
      }

      const text =
        json?.candidates?.[0]?.content?.parts
          ?.map((p: { text?: string }) => p.text ?? "")
          .join("\n")
          .trim() ?? "";

      const usage = {
        promptTokens: json?.usageMetadata?.promptTokenCount ?? 0,
        completionTokens: json?.usageMetadata?.candidatesTokenCount ?? 0,
        totalTokens: json?.usageMetadata?.totalTokenCount ?? 0,
      };

      await logAiUsage({
        userId: options.userId,
        feature: options.feature,
        provider: "gemini",
        model: status.model,
        ...usage,
        status: "success",
      });

      return {
        ok: true,
        configured: true,
        text,
        provider: "gemini",
        model: status.model,
        usage,
      };
    }

    // OpenAI-compatible provider (OpenAI, Groq, OpenRouter, etc.)
    const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(
      /\/$/,
      ""
    );
    const apiKey = process.env.OPENAI_API_KEY!.trim();

    const userContent: unknown =
      options.attachment && options.attachment.mimeType.startsWith("image/")
        ? [
            { type: "text", text: options.userPrompt },
            {
              type: "image_url",
              image_url: {
                url: `data:${options.attachment.mimeType};base64,${options.attachment.base64Data}`,
              },
            },
          ]
        : options.userPrompt;

    const isOpenRouter = baseUrl.includes("openrouter.ai");
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        ...(isOpenRouter
          ? {
              "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
              "X-Title": "SYLLABRIX",
            }
          : {}),
      },
      body: JSON.stringify({
        model: status.model,
        temperature: options.temperature ?? (options.jsonMode ? 0.2 : 0.5),
        ...(isOpenRouter
          ? { reasoning: { effort: options.reasoningEffort ?? "none" } }
          : {}),
        ...(options.jsonMode && !isOpenRouter
          ? { response_format: { type: "json_object" } }
          : {}),
        messages: [
          { role: "system", content: options.systemPrompt },
          { role: "user", content: userContent },
        ],
      }),
    });

    const json = await response.json();
    if (!response.ok) {
      const msg = json?.error?.message || `AI API returned ${response.status}`;
      await logAiUsage({
        userId: options.userId,
        feature: options.feature,
        provider: isOpenRouter ? "openrouter" : "openai",
        model: status.model,
        status: "error",
        errorMessage: msg,
      });
      return {
        ok: false,
        configured: true,
        text: "",
        provider: isOpenRouter ? "openrouter" : "openai",
        model: status.model,
        error: msg,
      };
    }

    const text = json?.choices?.[0]?.message?.content?.trim() ?? "";
    if (!text) {
      const msg = "AI model returned an empty response. Please retry.";
      await logAiUsage({
        userId: options.userId,
        feature: options.feature,
        provider: isOpenRouter ? "openrouter" : "openai",
        model: status.model,
        status: "error",
        errorMessage: msg,
      });
      return {
        ok: false,
        configured: true,
        text: "",
        provider: isOpenRouter ? "openrouter" : "openai",
        model: status.model,
        error: msg,
      };
    }
    const usage = {
      promptTokens: json?.usage?.prompt_tokens ?? 0,
      completionTokens: json?.usage?.completion_tokens ?? 0,
      totalTokens: json?.usage?.total_tokens ?? 0,
    };

    await logAiUsage({
      userId: options.userId,
      feature: options.feature,
      provider: isOpenRouter ? "openrouter" : "openai",
      model: status.model,
      ...usage,
      status: "success",
    });

    return {
      ok: true,
      configured: true,
      text,
      provider: isOpenRouter ? "openrouter" : "openai",
      model: status.model,
      usage,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "AI request failed";
    await logAiUsage({
      userId: options.userId,
      feature: options.feature,
      provider: status.provider,
      model: status.model,
      status: "error",
      errorMessage: msg,
    });
    return {
      ok: false,
      configured: true,
      text: "",
      provider: status.provider,
      model: status.model,
      error: msg,
    };
  }
}

export async function createAiStreamResponse(
  options: AiCallOptions & {
    onFinished?: (fullText: string, usage: { promptTokens: number; completionTokens: number; totalTokens: number }) => Promise<void>;
  }
): Promise<{
  ok: boolean;
  configured: boolean;
  response?: Response;
  provider: string;
  model: string;
  error?: string;
}> {
  const status = getAiProviderStatus();
  if (!status.configured || !status.provider || !status.model) {
    return {
      ok: false,
      configured: false,
      provider: "none",
      model: "none",
      error: status.reason || "AI provider is not configured.",
    };
  }

  const quota = await enforceQuotaAndLog(options.userId, options.role, options.feature);
  if (!quota.allowed) {
    return {
      ok: false,
      configured: true,
      provider: status.provider,
      model: status.model,
      error: quota.error,
    };
  }

  // Fallback to single completion turned into SSE stream for Gemini
  if (status.provider === "gemini") {
    const single = await generateWithAi(options);
    if (!single.ok) {
      return {
        ok: false,
        configured: true,
        provider: "gemini",
        model: status.model,
        error: single.error,
      };
    }
    if (options.onFinished) {
      await options.onFinished(
        single.text,
        single.usage ?? { promptTokens: 0, completionTokens: 0, totalTokens: 0 }
      );
    }
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ delta: single.text })}\n\n`)
        );
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({
              done: true,
              provider: single.provider,
              model: single.model,
            })}\n\n`
          )
        );
        controller.close();
      },
    });
    return {
      ok: true,
      configured: true,
      provider: single.provider,
      model: single.model,
      response: new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      }),
    };
  }

  const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(
    /\/$/,
    ""
  );
  const apiKey = process.env.OPENAI_API_KEY!.trim();
  const isOpenRouter = baseUrl.includes("openrouter.ai");

  const userContent: unknown =
    options.attachment && options.attachment.mimeType.startsWith("image/")
      ? [
          { type: "text", text: options.userPrompt },
          {
            type: "image_url",
            image_url: {
              url: `data:${options.attachment.mimeType};base64,${options.attachment.base64Data}`,
            },
          },
        ]
      : options.userPrompt;

  const upstream = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      ...(isOpenRouter
        ? {
            "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
            "X-Title": "SYLLABRIX",
          }
        : {}),
    },
    body: JSON.stringify({
      model: status.model,
      stream: true,
      temperature: options.temperature ?? 0.4,
      ...(isOpenRouter
        ? { reasoning: { effort: options.reasoningEffort ?? "none" } }
        : {}),
      messages: [
        { role: "system", content: options.systemPrompt },
        { role: "user", content: userContent },
      ],
    }),
  });

  if (!upstream.ok || !upstream.body) {
    const errJson = await upstream.json().catch(() => null);
    const msg = errJson?.error?.message || `AI API returned ${upstream.status}`;
    await logAiUsage({
      userId: options.userId,
      feature: options.feature,
      provider: status.provider,
      model: status.model,
      status: "error",
      errorMessage: msg,
    });
    return {
      ok: false,
      configured: true,
      provider: status.provider,
      model: status.model,
      error: msg,
    };
  }

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let accumulated = "";
  const usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };

  const sseStream = new ReadableStream({
    async start(controller) {
      let buffer = "";
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const raw = trimmed.slice(5).trim();
            if (raw === "[DONE]") continue;
            try {
              const json = JSON.parse(raw);
              const delta = json?.choices?.[0]?.delta?.content;
              if (typeof delta === "string" && delta.length > 0) {
                accumulated += delta;
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify({ delta })}\n\n`)
                );
              }
              if (json?.usage) {
                usage.promptTokens = json.usage.prompt_tokens ?? usage.promptTokens;
                usage.completionTokens =
                  json.usage.completion_tokens ?? usage.completionTokens;
                usage.totalTokens = json.usage.total_tokens ?? usage.totalTokens;
              }
            } catch {
              // Skip incomplete SSE chunk
            }
          }
        }

        const finalText = accumulated.trim();
        await logAiUsage({
          userId: options.userId,
          feature: options.feature,
          provider: status.provider!,
          model: status.model!,
          ...usage,
          status: finalText ? "success" : "error",
          errorMessage: finalText ? undefined : "Empty streaming response",
        });
        if (finalText && options.onFinished) {
          await options.onFinished(finalText, usage);
        }
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({
              done: true,
              provider: status.provider,
              model: status.model,
            })}\n\n`
          )
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Streaming interrupted";
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ error: msg })}\n\n`)
        );
      } finally {
        controller.close();
      }
    },
  });

  return {
    ok: true,
    configured: true,
    provider: status.provider,
    model: status.model,
    response: new Response(sseStream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    }),
  };
}
