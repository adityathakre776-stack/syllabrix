import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiAuthContext } from "@/lib/auth/session";
import { createAdminClient, hasAdminSecretKey } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/utils";
import { logAuditEvent } from "@/lib/audit";
import { createBulkNotifications } from "@/lib/notifications";

const courseSchema = z.object({
  code: z.string().trim().min(2).max(40),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(4000).optional(),
  thumbnailUrl: z.string().trim().url().optional().or(z.literal("")),
  instructorName: z.string().trim().max(120).optional(),
  instructorEmail: z.string().trim().email().optional().or(z.literal("")),
  branch: z.string().trim().max(80).optional(),
  semester: z.string().trim().max(40).optional(),
  targetBatches: z.array(z.string().trim()).optional(),
  visibility: z.enum(["public", "enrolled", "batch", "private"]).optional(),
  isPublished: z.boolean().optional(),
});

export async function GET() {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  const { data, error } = await db
    .from("courses")
    .select("*, subjects(id), enrollments(id)")
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ courses: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = courseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid course data." },
      { status: 400 }
    );
  }

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  const baseSlug = slugify(parsed.data.title) || slugify(parsed.data.code);
  const uniqueSlug = `${baseSlug}-${Date.now().toString(36).slice(-4)}`;

  const { data, error } = await db
    .from("courses")
    .insert({
      code: parsed.data.code.toUpperCase(),
      title: parsed.data.title,
      slug: uniqueSlug,
      description: parsed.data.description || null,
      thumbnail_url: parsed.data.thumbnailUrl || null,
      instructor_name: parsed.data.instructorName || null,
      instructor_email: parsed.data.instructorEmail || null,
      branch: parsed.data.branch || null,
      semester: parsed.data.semester || null,
      target_batches: parsed.data.targetBatches ?? [],
      visibility: parsed.data.visibility ?? "enrolled",
      is_published: parsed.data.isPublished ?? false,
      created_by: auth.ctx.userId,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await logAuditEvent({
    actorUserId: auth.ctx.userId,
    actorRole: "admin",
    action: "course.created",
    entityType: "course",
    entityId: data.id,
    metadata: { code: data.code, title: data.title },
  });

  return NextResponse.json({ ok: true, course: data });
}

export async function PATCH(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body.id !== "string") {
    return NextResponse.json({ error: "Course id required." }, { status: 400 });
  }

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();

  if (body.action === "toggle_publish") {
    const { data, error } = await db
      .from("courses")
      .update({ is_published: Boolean(body.isPublished) })
      .eq("id", body.id)
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await logAuditEvent({
      actorUserId: auth.ctx.userId,
      actorRole: "admin",
      action: body.isPublished ? "course.published" : "course.unpublished",
      entityType: "course",
      entityId: body.id,
    });
    return NextResponse.json({ ok: true, course: data });
  }

  if (body.action === "enroll_batch" && typeof body.batch === "string") {
    const { data: students } = await db
      .from("students")
      .select("id, user_id")
      .eq("batch", body.batch)
      .eq("is_active", true)
      .is("deleted_at", null);

    if (students && students.length > 0) {
      await db.from("enrollments").upsert(
        students.map((s) => ({
          course_id: body.id,
          student_id: s.id,
          batch: body.batch,
          enrolled_by: auth.ctx.userId,
        })),
        { onConflict: "course_id,student_id" }
      );
      await createBulkNotifications(
        students.map((s) => s.user_id),
        {
          title: "New Course Assigned",
          message: `You have been enrolled in a course for batch ${body.batch}.`,
          category: "course",
          link: `/student/courses/${body.id}`,
        }
      );
    }
    return NextResponse.json({ ok: true, enrolledCount: students?.length ?? 0 });
  }

  if (body.action === "announce") {
    const { data: ann, error } = await db
      .from("course_announcements")
      .insert({
        course_id: body.id,
        title: String(body.title || "Course Update").trim(),
        body: String(body.message || "").trim(),
        batch: body.batch ? String(body.batch).trim() : null,
        created_by: auth.ctx.userId,
      })
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    const { data: enrolled } = await db
      .from("enrollments")
      .select("students!inner(user_id)")
      .eq("course_id", body.id);

    const userIds = (enrolled ?? []).map(
      (e) => (e.students as unknown as { user_id: string }).user_id
    );
    await createBulkNotifications(userIds, {
      title: `Announcement: ${ann.title}`,
      message: ann.body.slice(0, 140),
      category: "announcement",
      link: `/student/courses/${body.id}`,
    });

    return NextResponse.json({ ok: true, announcement: ann });
  }

  const parsed = courseSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload." }, { status: 400 });
  }

  const { data, error } = await db
    .from("courses")
    .update({
      ...(parsed.data.code !== undefined ? { code: parsed.data.code.toUpperCase() } : {}),
      ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
      ...(parsed.data.description !== undefined
        ? { description: parsed.data.description || null }
        : {}),
      ...(parsed.data.thumbnailUrl !== undefined
        ? { thumbnail_url: parsed.data.thumbnailUrl || null }
        : {}),
      ...(parsed.data.instructorName !== undefined
        ? { instructor_name: parsed.data.instructorName || null }
        : {}),
      ...(parsed.data.instructorEmail !== undefined
        ? { instructor_email: parsed.data.instructorEmail || null }
        : {}),
      ...(parsed.data.branch !== undefined ? { branch: parsed.data.branch || null } : {}),
      ...(parsed.data.semester !== undefined ? { semester: parsed.data.semester || null } : {}),
      ...(parsed.data.targetBatches !== undefined
        ? { target_batches: parsed.data.targetBatches }
        : {}),
      ...(parsed.data.visibility !== undefined ? { visibility: parsed.data.visibility } : {}),
      ...(parsed.data.isPublished !== undefined
        ? { is_published: parsed.data.isPublished }
        : {}),
    })
    .eq("id", body.id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAuditEvent({
    actorUserId: auth.ctx.userId,
    actorRole: "admin",
    action: "course.updated",
    entityType: "course",
    entityId: body.id,
  });

  return NextResponse.json({ ok: true, course: data });
}

export async function DELETE(request: Request) {
  const auth = await getApiAuthContext("admin");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Course id required." }, { status: 400 });
  }

  const db = hasAdminSecretKey() ? createAdminClient() : await createClient();
  const { error } = await db
    .from("courses")
    .update({ deleted_at: new Date().toISOString(), is_published: false })
    .eq("id", id);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAuditEvent({
    actorUserId: auth.ctx.userId,
    actorRole: "admin",
    action: "course.archived",
    entityType: "course",
    entityId: id,
  });

  return NextResponse.json({ ok: true });
}
