-- ============================================================================
-- SYLLABRIX Educational Platform — RLS Policies, Auth Triggers & Storage
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. PRIVATE SECURITY DEFINER HELPERS (not exposed via Data API)
-- ----------------------------------------------------------------------------

grant usage on schema private to authenticated, service_role;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
      and p.is_active = true
  );
$$;

create or replace function private.current_student_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.id
  from public.students s
  join public.profiles p on p.id = s.user_id
  where s.user_id = (select auth.uid())
    and s.is_active = true
    and s.deleted_at is null
    and p.is_active = true
  limit 1;
$$;

create or replace function private.current_student_batch()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select s.batch
  from public.students s
  where s.user_id = (select auth.uid())
    and s.is_active = true
    and s.deleted_at is null
  limit 1;
$$;

create or replace function private.can_access_course(target_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    private.is_admin()
    or exists (
      select 1
      from public.courses c
      where c.id = target_course_id
        and c.is_published = true
        and c.deleted_at is null
        and (
          c.visibility = 'public'
          or (
            c.visibility = 'batch'
            and private.current_student_batch() is not null
            and private.current_student_batch() = any(c.target_batches)
          )
          or exists (
            select 1
            from public.enrollments e
            where e.course_id = c.id
              and e.student_id = private.current_student_id()
              and e.status in ('active', 'completed')
          )
        )
    );
$$;

create or replace function private.can_access_exam(target_exam_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    private.is_admin()
    or exists (
      select 1
      from public.examinations ex
      where ex.id = target_exam_id
        and ex.deleted_at is null
        and ex.status in ('scheduled', 'active', 'completed')
        and (
          exists (
            select 1
            from public.examination_assignments ea
            where ea.examination_id = ex.id
              and (
                ea.student_id = private.current_student_id()
                or (ea.batch is not null and ea.batch = private.current_student_batch())
              )
          )
          or (
            not exists (
              select 1 from public.examination_assignments ea2 where ea2.examination_id = ex.id
            )
            and (
              (ex.batch is not null and ex.batch = private.current_student_batch())
              or (
                ex.batch is null
                and exists (
                  select 1
                  from public.enrollments e
                  where e.course_id = ex.course_id
                    and e.student_id = private.current_student_id()
                    and e.status in ('active', 'completed')
                )
              )
            )
          )
        )
    );
$$;

grant execute on function private.is_admin() to authenticated, service_role;
grant execute on function private.current_student_id() to authenticated, service_role;
grant execute on function private.current_student_batch() to authenticated, service_role;
grant execute on function private.can_access_course(uuid) to authenticated, service_role;
grant execute on function private.can_access_exam(uuid) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 2. PREVENT SELF-ESCALATION ON PROFILES & AUTO-PROVISION TRIGGER
-- ----------------------------------------------------------------------------

create or replace function private.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Only service_role or an active admin may modify role/is_active
  if (new.role is distinct from old.role or new.is_active is distinct from old.is_active) then
    if current_setting('role', true) <> 'service_role' and not private.is_admin() then
      raise exception 'Unauthorized modification of protected profile fields' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_role on public.profiles;
create trigger trg_protect_profile_role
  before update on public.profiles
  for each row execute function private.protect_profile_role();

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  assigned_role text;
  user_full_name text;
  gen_code text;
  gen_username text;
begin
  -- Never trust user_metadata for role authorization; only honor app_metadata set by admin/service_role
  assigned_role := case
    when (new.raw_app_meta_data ->> 'role') = 'admin' then 'admin'
    else 'student'
  end;

  user_full_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(coalesce(new.email, 'Student'), '@', 1)
  );

  insert into public.profiles (id, email, full_name, role, must_change_password)
  values (
    new.id,
    coalesce(new.email, ''),
    user_full_name,
    assigned_role,
    coalesce((new.raw_app_meta_data ->> 'must_change_password')::boolean, false)
  )
  on conflict (id) do nothing;

  if assigned_role = 'student' and not exists (select 1 from public.students where user_id = new.id) then
    gen_code := 'SYL-' || to_char(now(), 'YYYY') || '-' || upper(substr(replace(new.id::text, '-', ''), 1, 6));
    gen_username := lower(regexp_replace(split_part(coalesce(new.email, 'stu'), '@', 1), '[^a-zA-Z0-9_]', '', 'g'))
      || '_' || substr(replace(new.id::text, '-', ''), 1, 4);

    insert into public.students (
      user_id,
      student_id_code,
      username,
      branch,
      semester,
      batch
    )
    values (
      new.id,
      gen_code,
      gen_username,
      nullif(trim(new.raw_user_meta_data ->> 'branch'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'semester'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'batch'), '')
    )
    on conflict (user_id) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ----------------------------------------------------------------------------
-- 3. ENABLE RLS ON ALL PUBLIC TABLES
-- ----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.admin_users enable row level security;
alter table public.students enable row level security;
alter table public.courses enable row level security;
alter table public.subjects enable row level security;
alter table public.chapters enable row level security;
alter table public.topics enable row level security;
alter table public.enrollments enable row level security;
alter table public.study_materials enable row level security;
alter table public.course_announcements enable row level security;
alter table public.ai_generation_jobs enable row level security;
alter table public.questions enable row level security;
alter table public.question_options enable row level security;
alter table public.question_papers enable row level security;
alter table public.paper_questions enable row level security;
alter table public.examinations enable row level security;
alter table public.examination_questions enable row level security;
alter table public.examination_assignments enable row level security;
alter table public.examination_attempts enable row level security;
alter table public.student_answers enable row level security;
alter table public.custom_tests enable row level security;
alter table public.custom_test_answers enable row level security;
alter table public.saved_questions enable row level security;
alter table public.assignments enable row level security;
alter table public.assignment_submissions enable row level security;
alter table public.notifications enable row level security;
alter table public.email_templates enable row level security;
alter table public.email_logs enable row level security;
alter table public.ai_usage_logs enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.student_achievements enable row level security;
alter table public.audit_logs enable row level security;
alter table public.system_settings enable row level security;
alter table public.contact_messages enable row level security;

-- ----------------------------------------------------------------------------
-- 4. LEAST-PRIVILEGE GRANTS & GRANULAR POLICIES
-- ----------------------------------------------------------------------------

-- Revoke broad anon privileges first, then grant explicitly per table
revoke all on all tables in schema public from anon;

-- PROFILES
grant select on public.profiles to authenticated;
revoke update on public.profiles from authenticated;
grant update (full_name, phone, avatar_url, updated_at) on public.profiles to authenticated;

create policy "profiles_select_own_or_admin"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id or (select private.is_admin()));

create policy "profiles_update_own"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy "profiles_admin_all"
  on public.profiles for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- ADMIN USERS
create policy "admin_users_admin_only"
  on public.admin_users for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- STUDENTS
create policy "students_select_own_or_admin"
  on public.students for select to authenticated
  using (
    (user_id = (select auth.uid()) and deleted_at is null)
    or (select private.is_admin())
  );

create policy "students_admin_all"
  on public.students for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- COURSES (anon can browse published public catalog)
grant select on public.courses to anon;
create policy "courses_anon_public_select"
  on public.courses for select to anon
  using (is_published = true and visibility = 'public' and deleted_at is null);

create policy "courses_authenticated_select"
  on public.courses for select to authenticated
  using ((select private.can_access_course(id)));

create policy "courses_admin_all"
  on public.courses for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- SUBJECTS
grant select on public.subjects to anon;
create policy "subjects_anon_public_select"
  on public.subjects for select to anon
  using (
    is_published = true and deleted_at is null and exists (
      select 1 from public.courses c
      where c.id = course_id and c.is_published = true and c.visibility = 'public' and c.deleted_at is null
    )
  );

create policy "subjects_authenticated_select"
  on public.subjects for select to authenticated
  using (
    (is_published = true and deleted_at is null and (select private.can_access_course(course_id)))
    or (select private.is_admin())
  );

create policy "subjects_admin_all"
  on public.subjects for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- CHAPTERS
grant select on public.chapters to anon;
create policy "chapters_anon_public_select"
  on public.chapters for select to anon
  using (
    is_published = true and deleted_at is null and exists (
      select 1 from public.subjects s
      join public.courses c on c.id = s.course_id
      where s.id = subject_id and s.is_published = true and s.deleted_at is null
        and c.is_published = true and c.visibility = 'public' and c.deleted_at is null
    )
  );

create policy "chapters_authenticated_select"
  on public.chapters for select to authenticated
  using (
    (is_published = true and deleted_at is null and exists (
      select 1 from public.subjects s
      where s.id = subject_id and s.is_published = true and s.deleted_at is null
        and (select private.can_access_course(s.course_id))
    ))
    or (select private.is_admin())
  );

create policy "chapters_admin_all"
  on public.chapters for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- TOPICS
create policy "topics_authenticated_select"
  on public.topics for select to authenticated
  using (
    (is_published = true and exists (
      select 1 from public.chapters ch
      join public.subjects s on s.id = ch.subject_id
      where ch.id = chapter_id and ch.is_published = true and ch.deleted_at is null
        and s.is_published = true and s.deleted_at is null
        and (select private.can_access_course(s.course_id))
    ))
    or (select private.is_admin())
  );

create policy "topics_admin_all"
  on public.topics for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- ENROLLMENTS
create policy "enrollments_select_own_or_admin"
  on public.enrollments for select to authenticated
  using (student_id = (select private.current_student_id()) or (select private.is_admin()));

create policy "enrollments_admin_all"
  on public.enrollments for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- STUDY MATERIALS
create policy "study_materials_select_enrolled_or_admin"
  on public.study_materials for select to authenticated
  using (
    (is_published = true and deleted_at is null and (select private.can_access_course(course_id)))
    or (select private.is_admin())
  );

create policy "study_materials_admin_all"
  on public.study_materials for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- COURSE ANNOUNCEMENTS
create policy "course_announcements_select"
  on public.course_announcements for select to authenticated
  using (
    (
      (select private.can_access_course(course_id))
      and (batch is null or batch = (select private.current_student_batch()))
    )
    or (select private.is_admin())
  );

create policy "course_announcements_admin_all"
  on public.course_announcements for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- QUESTION BANK & AI JOBS (STRICT ADMIN-ONLY DIRECT ACCESS: NEVER EXPOSE ANSWER KEYS TO STUDENTS)
create policy "ai_generation_jobs_admin_only"
  on public.ai_generation_jobs for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "questions_admin_only"
  on public.questions for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "question_options_admin_only"
  on public.question_options for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "question_papers_admin_only"
  on public.question_papers for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "paper_questions_admin_only"
  on public.paper_questions for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "examination_questions_admin_only"
  on public.examination_questions for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- EXAMINATIONS & ASSIGNMENTS
create policy "examinations_select_assigned_or_admin"
  on public.examinations for select to authenticated
  using ((select private.can_access_exam(id)));

create policy "examinations_admin_all"
  on public.examinations for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "examination_assignments_select_own_or_admin"
  on public.examination_assignments for select to authenticated
  using (
    student_id = (select private.current_student_id())
    or (batch is not null and batch = (select private.current_student_batch()))
    or (select private.is_admin())
  );

create policy "examination_assignments_admin_all"
  on public.examination_assignments for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- EXAMINATION ATTEMPTS & ANSWERS (students read own; mutations run strictly via server-side API)
create policy "examination_attempts_select_own_or_admin"
  on public.examination_attempts for select to authenticated
  using (student_id = (select private.current_student_id()) or (select private.is_admin()));

create policy "examination_attempts_admin_all"
  on public.examination_attempts for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "student_answers_select_own_or_admin"
  on public.student_answers for select to authenticated
  using (
    exists (
      select 1 from public.examination_attempts ea
      where ea.id = attempt_id
        and ea.student_id = (select private.current_student_id())
    )
    or (select private.is_admin())
  );

create policy "student_answers_admin_all"
  on public.student_answers for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- CUSTOM TESTS & SAVED QUESTIONS
create policy "custom_tests_select_own_or_admin"
  on public.custom_tests for select to authenticated
  using (student_id = (select private.current_student_id()) or (select private.is_admin()));

create policy "custom_tests_admin_all"
  on public.custom_tests for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "custom_test_answers_select_own_or_admin"
  on public.custom_test_answers for select to authenticated
  using (
    exists (
      select 1 from public.custom_tests ct
      where ct.id = custom_test_id
        and ct.student_id = (select private.current_student_id())
    )
    or (select private.is_admin())
  );

create policy "custom_test_answers_admin_all"
  on public.custom_test_answers for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "saved_questions_own_all"
  on public.saved_questions for all to authenticated
  using (student_id = (select private.current_student_id()) or (select private.is_admin()))
  with check (student_id = (select private.current_student_id()) or (select private.is_admin()));

-- ASSIGNMENTS & SUBMISSIONS
create policy "assignments_select_enrolled_or_admin"
  on public.assignments for select to authenticated
  using (
    (
      status in ('published', 'closed')
      and deleted_at is null
      and (select private.can_access_course(course_id))
      and (batch is null or batch = (select private.current_student_batch()))
    )
    or (select private.is_admin())
  );

create policy "assignments_admin_all"
  on public.assignments for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "assignment_submissions_select_own_or_admin"
  on public.assignment_submissions for select to authenticated
  using (student_id = (select private.current_student_id()) or (select private.is_admin()));

create policy "assignment_submissions_admin_all"
  on public.assignment_submissions for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- NOTIFICATIONS
revoke update on public.notifications from authenticated;
grant update (is_read, read_at) on public.notifications to authenticated;

create policy "notifications_select_own_or_admin"
  on public.notifications for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

create policy "notifications_update_own"
  on public.notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "notifications_admin_all"
  on public.notifications for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- EMAIL TEMPLATES & LOGS (admin only)
create policy "email_templates_admin_only"
  on public.email_templates for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "email_logs_admin_only"
  on public.email_logs for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- AI USAGE LOGS & CONVERSATIONS
create policy "ai_usage_logs_select_own_or_admin"
  on public.ai_usage_logs for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

create policy "ai_usage_logs_admin_all"
  on public.ai_usage_logs for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "ai_conversations_own_all"
  on public.ai_conversations for all to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()))
  with check (user_id = (select auth.uid()) or (select private.is_admin()));

create policy "ai_messages_own_all"
  on public.ai_messages for all to authenticated
  using (
    exists (
      select 1 from public.ai_conversations c
      where c.id = conversation_id
        and c.user_id = (select auth.uid())
    )
    or (select private.is_admin())
  )
  with check (
    exists (
      select 1 from public.ai_conversations c
      where c.id = conversation_id
        and c.user_id = (select auth.uid())
    )
    or (select private.is_admin())
  );

-- ACHIEVEMENTS
create policy "student_achievements_select_own_or_admin"
  on public.student_achievements for select to authenticated
  using (student_id = (select private.current_student_id()) or (select private.is_admin()));

create policy "student_achievements_admin_all"
  on public.student_achievements for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- AUDIT LOGS (admin read only)
create policy "audit_logs_admin_select"
  on public.audit_logs for select to authenticated
  using ((select private.is_admin()));

-- SYSTEM SETTINGS (public keys readable by anon/auth; all managed by admin)
grant select on public.system_settings to anon;
create policy "system_settings_public_select"
  on public.system_settings for select to anon, authenticated
  using (is_public = true or (select private.is_admin()));

create policy "system_settings_admin_all"
  on public.system_settings for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- CONTACT MESSAGES (admin reads/updates; submissions validated via server API)
create policy "contact_messages_admin_only"
  on public.contact_messages for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- ----------------------------------------------------------------------------
-- 5. SUPABASE STORAGE BUCKETS & POLICIES
-- ----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 2097152, array['image/png','image/jpeg','image/webp','image/gif']),
  ('course-thumbnails', 'course-thumbnails', true, 5242880, array['image/png','image/jpeg','image/webp']),
  ('course-materials', 'course-materials', false, 26214400, array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.presentationml.presentation','image/png','image/jpeg','image/webp','text/plain']),
  ('assignment-files', 'assignment-files', false, 20971520, array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','image/png','image/jpeg','image/webp','text/plain']),
  ('ai-documents', 'ai-documents', false, 26214400, array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','image/png','image/jpeg','image/webp','text/plain'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Storage RLS on storage.objects
drop policy if exists "avatars_owner_manage" on storage.objects;
create policy "avatars_owner_manage"
  on storage.objects for all to authenticated
  using (
    bucket_id = 'avatars'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_admin()))
  )
  with check (
    bucket_id = 'avatars'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_admin()))
  );

drop policy if exists "course_thumbnails_admin_manage" on storage.objects;
create policy "course_thumbnails_admin_manage"
  on storage.objects for all to authenticated
  using (bucket_id = 'course-thumbnails' and (select private.is_admin()))
  with check (bucket_id = 'course-thumbnails' and (select private.is_admin()));

drop policy if exists "private_buckets_admin_manage" on storage.objects;
create policy "private_buckets_admin_manage"
  on storage.objects for all to authenticated
  using (
    bucket_id in ('course-materials', 'assignment-files', 'ai-documents')
    and (select private.is_admin())
  )
  with check (
    bucket_id in ('course-materials', 'assignment-files', 'ai-documents')
    and (select private.is_admin())
  );

drop policy if exists "student_assignment_uploads_own" on storage.objects;
create policy "student_assignment_uploads_own"
  on storage.objects for all to authenticated
  using (
    bucket_id = 'assignment-files'
    and (storage.foldername(name))[1] = 'submissions'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'assignment-files'
    and (storage.foldername(name))[1] = 'submissions'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );

drop policy if exists "student_ai_documents_own" on storage.objects;
create policy "student_ai_documents_own"
  on storage.objects for all to authenticated
  using (
    bucket_id = 'ai-documents'
    and (storage.foldername(name))[1] = 'student'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'ai-documents'
    and (storage.foldername(name))[1] = 'student'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );
