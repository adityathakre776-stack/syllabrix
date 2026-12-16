"use client";

import React, { useState } from "react";
import { Check, Copy, Play, Sparkles, Terminal } from "lucide-react";
import { cn } from "@/lib/utils";

const COMPILER_LANG_MAP: Record<string, string> = {
  c: "c",
  cpp: "cpp",
  "c++": "cpp",
  cxx: "cpp",
  py: "python",
  python: "python",
  python3: "python",
  js: "javascript",
  javascript: "javascript",
  node: "javascript",
  ts: "javascript",
  java: "java",
  sql: "sql",
  sqlite: "sql",
};

interface RichAiResponseProps {
  content: string;
  isUser?: boolean;
  onRunInCompiler?: (code: string, language: string) => void;
}

function getSemanticBoldClass(text: string, isUser: boolean): string {
  if (isUser) return "font-semibold text-white underline decoration-white/30 underline-offset-2";
  const lower = text.toLowerCase();
  if (
    lower.includes("error") ||
    lower.includes("bug") ||
    lower.includes("warning") ||
    lower.includes("wrong") ||
    lower.includes("avoid")
  ) {
    return "font-semibold text-rose-600 dark:text-rose-400";
  }
  if (
    lower.includes("fix") ||
    lower.includes("correct") ||
    lower.includes("answer") ||
    lower.includes("output") ||
    lower.includes("solution") ||
    lower.includes("tip") ||
    lower.includes("result")
  ) {
    return "font-semibold text-emerald-700 dark:text-emerald-400";
  }
  if (
    lower.includes("complexity") ||
    lower.includes("time") ||
    lower.includes("space") ||
    lower.includes("note") ||
    lower.includes("important")
  ) {
    return "font-semibold text-amber-700 dark:text-amber-300";
  }
  return "font-semibold text-indigo-700 dark:text-indigo-300";
}

function renderInlineTokens(text: string, isUser: boolean): React.ReactNode[] {
  // Clean unclosed bold markers so raw "**" never leaks visually during or after streaming
  const cleaned = text.replace(/\*\*([^*]+)$/, "$1");

  const nodes: React.ReactNode[] = [];
  // Match inline code, bold (**...** or __...__), links [text](url), and clean italics (*...*)
  const pattern =
    /(`[^`\n]+`|\*\*[^*\n]+?\*\*|__[^_\n]+?__|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|(?<!\w)\*[^*\s][^*\n]*?\*(?!\w))/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  while ((match = pattern.exec(cleaned)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(cleaned.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith("`") && token.endsWith("`")) {
      const inner = token.slice(1, -1);
      nodes.push(
        <code
          key={`code-${keyCounter++}`}
          className={cn(
            "mx-0.5 rounded-md px-1.5 py-0.5 font-mono text-[12px] font-medium",
            isUser
              ? "bg-white/20 text-white"
              : "border border-indigo-400/25 bg-indigo-500/10 text-violet-700 dark:text-cyan-300"
          )}
        >
          {inner}
        </code>
      );
    } else if (
      (token.startsWith("**") && token.endsWith("**")) ||
      (token.startsWith("__") && token.endsWith("__"))
    ) {
      const inner = token.slice(2, -2);
      nodes.push(
        <strong
          key={`bold-${keyCounter++}`}
          className={getSemanticBoldClass(inner, isUser)}
        >
          {inner}
        </strong>
      );
    } else if (token.startsWith("[")) {
      const linkMatch = token.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
      if (linkMatch) {
        nodes.push(
          <a
            key={`lnk-${keyCounter++}`}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-indigo-600 underline decoration-indigo-400/50 underline-offset-2 hover:text-indigo-500 dark:text-cyan-300"
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith("*") && token.endsWith("*") && token.length > 2) {
      const inner = token.slice(1, -1);
      nodes.push(
        <em
          key={`em-${keyCounter++}`}
          className={isUser ? "italic text-white/95" : "italic text-slate-700 dark:text-slate-200"}
        >
          {inner}
        </em>
      );
    } else {
      nodes.push(token);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < cleaned.length) {
    nodes.push(cleaned.slice(lastIndex));
  }

  // Final safeguard: strip any stray literal double asterisks
  return nodes.map((node, idx) =>
    typeof node === "string" ? (
      <React.Fragment key={`txt-${idx}`}>{node.replace(/\*\*/g, "")}</React.Fragment>
    ) : (
      node
    )
  );
}

interface Segment {
  kind: "text" | "code";
  lang?: string;
  content: string;
}

function splitCodeBlocks(raw: string): Segment[] {
  const segments: Segment[] = [];
  const fenceRegex = /```([a-zA-Z0-9_+#.-]*)\r?\n([\s\S]*?)```/g;
  let last = 0;
  let m: RegExpExecArray | null;

  while ((m = fenceRegex.exec(raw)) !== null) {
    if (m.index > last) {
      segments.push({ kind: "text", content: raw.slice(last, m.index) });
    }
    segments.push({
      kind: "code",
      lang: (m[1] || "text").trim().toLowerCase(),
      content: m[2].replace(/\n$/, ""),
    });
    last = m.index + m[0].length;
  }

  if (last < raw.length) {
    const rest = raw.slice(last);
    // Support in-progress streamed open code fence gracefully
    const openFence = rest.match(/^([\s\S]*?)```([a-zA-Z0-9_+#.-]*)\r?\n([\s\S]*)$/);
    if (openFence) {
      if (openFence[1]) {
        segments.push({ kind: "text", content: openFence[1] });
      }
      segments.push({
        kind: "code",
        lang: (openFence[2] || "code").trim().toLowerCase(),
        content: openFence[3],
      });
    } else {
      segments.push({ kind: "text", content: rest });
    }
  }

  return segments;
}

function CodeBlockCard({
  lang,
  code,
  onRunInCompiler,
}: {
  lang: string;
  code: string;
  onRunInCompiler?: (code: string, language: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const runnableLang = COMPILER_LANG_MAP[lang.toLowerCase()];

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-slate-700/70 bg-slate-950 text-slate-100 shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 bg-slate-900/90 px-3.5 py-2 text-[11px]">
        <div className="flex items-center gap-2">
          <Terminal className="size-3.5 text-cyan-400" />
          <span className="rounded bg-indigo-500/20 px-2 py-0.5 font-mono font-semibold uppercase text-cyan-300">
            {lang || "code"}
          </span>
          <span className="text-slate-400">{code.split(/\r?\n/).length} lines</span>
        </div>
        <div className="flex items-center gap-1.5">
          {runnableLang && onRunInCompiler ? (
            <button
              type="button"
              onClick={() => onRunInCompiler(code, runnableLang)}
              className="flex items-center gap-1 rounded-md bg-emerald-600/90 px-2.5 py-1 font-medium text-white transition-colors hover:bg-emerald-500 cursor-pointer"
            >
              <Play className="size-3 fill-current" />
              Run &amp; Debug
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(code);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="flex items-center gap-1 rounded-md border border-slate-700 px-2 py-1 text-slate-300 transition-colors hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="size-3 text-emerald-400" /> Copied
              </>
            ) : (
              <>
                <Copy className="size-3" /> Copy
              </>
            )}
          </button>
        </div>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-emerald-100/95">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderTextBlocks(text: string, isUser: boolean): React.ReactNode {
  const lines = text.split(/\r?\n/);
  const out: React.ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push(<hr key={`hr-${blockKey++}`} className="my-2.5 border-border/70" />);
      i++;
      continue;
    }

    // Heading (# .. ####)
    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      const level = hMatch[1].length;
      const headingText = hMatch[2].replace(/\*\*/g, "").trim();
      out.push(
        <div
          key={`hd-${blockKey++}`}
          className={cn(
            "flex items-center gap-2 pt-2 first:pt-0",
            level <= 2
              ? "border-b border-indigo-200/70 pb-1 text-[15px] font-bold text-indigo-800 dark:border-indigo-500/25 dark:text-indigo-200"
              : "text-sm font-semibold text-violet-700 dark:text-violet-300"
          )}
        >
          <Sparkles className="size-3.5 shrink-0 text-indigo-500" />
          <span>{renderInlineTokens(headingText, isUser)}</span>
        </div>
      );
      i++;
      continue;
    }

    // Markdown table
    if (
      trimmed.startsWith("|") &&
      trimmed.endsWith("|") &&
      i + 1 < lines.length &&
      /^\|[\s:|-]+\|$/.test(lines[i + 1].trim())
    ) {
      const parseRow = (rowStr: string) =>
        rowStr
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());

      const headers = parseRow(trimmed);
      i += 2; // skip header + separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(parseRow(lines[i]));
        i++;
      }

      out.push(
        <div
          key={`tbl-${blockKey++}`}
          className="my-2.5 overflow-x-auto rounded-xl border border-border/80 bg-card/80"
        >
          <table className="w-full text-left text-xs">
            <thead className="bg-indigo-500/10 text-indigo-900 dark:text-indigo-200">
              <tr>
                {headers.map((h, hIdx) => (
                  <th key={hIdx} className="px-3 py-2 font-semibold">
                    {renderInlineTokens(h, isUser)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {rows.map((r, rIdx) => (
                <tr key={rIdx} className="hover:bg-secondary/30">
                  {r.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3 py-2">
                      {renderInlineTokens(cell, isUser)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Blockquote / Callout (> ...)
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      out.push(
        <div
          key={`bq-${blockKey++}`}
          className={cn(
            "my-2 rounded-r-xl border-l-4 px-3.5 py-2.5 text-sm leading-relaxed",
            isUser
              ? "border-white/60 bg-white/10 text-white"
              : "border-emerald-500 bg-emerald-500/10 text-slate-800 dark:text-emerald-100"
          )}
        >
          {quoteLines.map((ql, idx) => (
            <p key={idx}>{renderInlineTokens(ql, isUser)}</p>
          ))}
        </div>
      );
      continue;
    }

    // Bullet list (- , * , + )
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ""));
        i++;
      }
      out.push(
        <ul key={`ul-${blockKey++}`} className="my-1.5 space-y-1.5">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5 text-sm leading-relaxed">
              <span
                className={cn(
                  "mt-2 size-1.5 shrink-0 rounded-full",
                  isUser ? "bg-white/80" : "bg-gradient-to-r from-indigo-500 to-violet-500"
                )}
              />
              <span className="flex-1">{renderInlineTokens(item, isUser)}</span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Numbered list (1. , 2. )
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: Array<{ num: string; text: string }> = [];
      while (i < lines.length) {
        const mNum = lines[i].trim().match(/^(\d+)[.)]\s+(.+)$/);
        if (!mNum) break;
        items.push({ num: mNum[1], text: mNum[2] });
        i++;
      }
      out.push(
        <ol key={`ol-${blockKey++}`} className="my-1.5 space-y-2">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5 text-sm leading-relaxed">
              <span
                className={cn(
                  "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
                  isUser
                    ? "bg-white/20 text-white"
                    : "bg-indigo-600/15 text-indigo-700 dark:bg-indigo-500/25 dark:text-indigo-200"
                )}
              >
                {item.num}
              </span>
              <span className="flex-1">{renderInlineTokens(item.text, isUser)}</span>
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Normal paragraph line (group contiguous prose lines cleanly)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const lt = lines[i].trim();
      if (
        !lt ||
        /^#{1,4}\s+/.test(lt) ||
        /^[-*+]\s+/.test(lt) ||
        /^\d+[.)]\s+/.test(lt) ||
        lt.startsWith(">") ||
        lt.startsWith("|") ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(lt)
      ) {
        break;
      }
      paraLines.push(lt);
      i++;
    }

    out.push(
      <p key={`p-${blockKey++}`} className="text-sm leading-relaxed">
        {paraLines.map((pl, idx) => (
          <React.Fragment key={idx}>
            {idx > 0 ? <br /> : null}
            {renderInlineTokens(pl, isUser)}
          </React.Fragment>
        ))}
      </p>
    );
  }

  return <div className="space-y-1.5">{out}</div>;
}

export function RichAiResponse({
  content,
  isUser = false,
  onRunInCompiler,
}: RichAiResponseProps) {
  const segments = splitCodeBlocks(content);

  return (
    <div className="space-y-2">
      {segments.map((seg, idx) =>
        seg.kind === "code" ? (
          <CodeBlockCard
            key={`blk-${idx}`}
            lang={seg.lang || "code"}
            code={seg.content}
            onRunInCompiler={onRunInCompiler}
          />
        ) : (
          <React.Fragment key={`blk-${idx}`}>
            {renderTextBlocks(seg.content, isUser)}
          </React.Fragment>
        )
      )}
    </div>
  );
}
