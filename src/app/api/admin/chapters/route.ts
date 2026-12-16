import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiAuthContext } from "@/lib/auth/session";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const chapterSchema = z.object({
  subjectId: z.string().uuid(),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000).optional(),
  chapterNumber: z.number().int().min(1).optional(),
  estimatedMinutes: z.number().int().min(1).optional(),
  isPublished: z.boolean().optional(),
});

const topicSchema = z.object({
  kind: z.literal("topic"),
  chapterId: z.string().uuid(),
  title: z.string().trim().min(2).max(160),
  summary: z.string().trim().max(1000).optional(),
  contentMarkdown: z.string().max(30000).optional(),
  orderIndex: z.number().int().min(0).optional(),
});

export async function GET(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { searchParams } = new URL(request.url);
  const subjectId = searchParams.get("subjectId");

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  let query = db
    .from("chapters")
    .select("*, subjects(id, code, title, course_id, courses(id, code, title)), topics(*)")
    .is("deleted_at", null)
    .order("chapter_number", { ascending: true });

  if (subjectId) query = query.eq("subject_id", subjectId);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ chapters: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();

  if (body?.kind === "topic") {
    const parsedTopic = topicSchema.safeParse(body);
    if (!parsedTopic.success) {
      return NextResponse.json({ error: "Invalid topic data." }, { status: 400 });
    }
    const { data, error } = await db
      .from("topics")
      .insert({
        chapter_id: parsedTopic.data.chapterId,
        title: parsedTopic.data.title,
        summary: parsedTopic.data.summary || null,
        content_markdown: parsedTopic.data.contentMarkdown || null,
        order_index: parsedTopic.data.orderIndex ?? 0,
      })
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true, topic: data });
  }

  const parsed = chapterSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid chapter data." },
      { status: 400 }
    );
  }

  const { data, error } = await db
    .from("chapters")
    .insert({
      subject_id: parsed.data.subjectId,
      title: parsed.data.title,
      description: parsed.data.description || null,
      chapter_number: parsed.data.chapterNumber ?? 1,
      estimated_minutes: parsed.data.estimatedMinutes ?? 30,
      is_published: parsed.data.isPublished ?? true,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, chapter: data });
}

export async function DELETE(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  const kind = searchParams.get("kind");
  if (!id) return NextResponse.json({ error: "Id required." }, { status: 400 });

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  if (kind === "topic") {
    const { error } = await db.from("topics").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  const { error } = await db
    .from("chapters")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
