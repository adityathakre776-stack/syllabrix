import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiAuthContext } from "@/lib/auth/session";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const subjectSchema = z.object({
  courseId: z.string().uuid(),
  code: z.string().trim().min(2).max(40),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000).optional(),
  orderIndex: z.number().int().min(0).optional(),
  isPublished: z.boolean().optional(),
});

export async function GET(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { searchParams } = new URL(request.url);
  const courseId = searchParams.get("courseId");

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  let query = db
    .from("subjects")
    .select("*, courses(id, code, title), chapters(id)")
    .is("deleted_at", null)
    .order("order_index", { ascending: true });

  if (courseId) query = query.eq("course_id", courseId);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ subjects: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = subjectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid subject data." },
      { status: 400 }
    );
  }

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  const { data, error } = await db
    .from("subjects")
    .insert({
      course_id: parsed.data.courseId,
      code: parsed.data.code.toUpperCase(),
      title: parsed.data.title,
      description: parsed.data.description || null,
      order_index: parsed.data.orderIndex ?? 0,
      is_published: parsed.data.isPublished ?? true,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, subject: data });
}

export async function PATCH(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  if (!body || typeof body.id !== "string") {
    return NextResponse.json({ error: "Subject id required." }, { status: 400 });
  }

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  const { data, error } = await db
    .from("subjects")
    .update({
      ...(body.title ? { title: String(body.title).trim() } : {}),
      ...(body.code ? { code: String(body.code).trim().toUpperCase() } : {}),
      ...(body.description !== undefined ? { description: body.description || null } : {}),
      ...(typeof body.isPublished === "boolean" ? { is_published: body.isPublished } : {}),
      ...(typeof body.orderIndex === "number" ? { order_index: body.orderIndex } : {}),
    })
    .eq("id", body.id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, subject: data });
}

export async function DELETE(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Subject id required." }, { status: 400 });

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  const { error } = await db
    .from("subjects")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
