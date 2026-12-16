-- ============================================================================
-- SYLLABRIX Educational Platform — Initial PostgreSQL Schema
-- ============================================================================

-- Private schema for internal security-definer helpers (never exposed via Data API)
create schema if not exists private;

-- Ensure required extensions are available
create extension if not exists pgcrypto with schema extensions;

-- Shared updated_at trigger function (hardened search_path)
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. PROFILES, ADMIN USERS & STUDENTS
-- ----------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null,
  role text not null default 'student' check (role in ('admin', 'student')),
  avatar_url text,
  phone text,
  is_active boolean not null default true,
  must_change_password boolean not null default false,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_role_idx on public.profiles (role);
create index if not exists profiles_email_idx on public.profiles (email);
create index if not exists profiles_is_active_idx on public.profiles (is_active);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create table if not exists public.admin_users (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  admin_code text unique,
  title text not null default 'Platform Administrator',
  department text,
  permissions jsonb not null default '{"all": true}'::jsonb,
  is_super_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists admin_users_user_id_idx on public.admin_users (user_id);

drop trigger if exists trg_admin_users_updated_at on public.admin_users;
create trigger trg_admin_users_updated_at
  before update on public.admin_users
  for each row execute function public.set_updated_at();

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  student_id_code text not null unique,
  username text not null unique,
  enrollment_number text unique,
  branch text,
  semester text,
  batch text,
  guardian_email text,
  streak_days integer not null default 0,
  longest_streak integer not null default 0,
  last_activity_date date,
  total_xp integer not null default 0,
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists students_user_id_idx on public.students (user_id);
create index if not exists students_batch_idx on public.students (batch);
create index if not exists students_branch_semester_idx on public.students (branch, semester);
create index if not exists students_is_active_idx on public.students (is_active) where deleted_at is null;

drop trigger if exists trg_students_updated_at on public.students;
create trigger trg_students_updated_at
  before update on public.students
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. COURSES, SUBJECTS, CHAPTERS, TOPICS, ENROLLMENTS & MATERIALS
-- ----------------------------------------------------------------------------

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null,
  slug text not null unique,
  description text,
  thumbnail_url text,
  instructor_name text,
  instructor_email text,
  branch text,
  semester text,
  target_batches text[] not null default '{}',
  visibility text not null default 'enrolled' check (visibility in ('public', 'enrolled', 'batch', 'private')),
  is_published boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists courses_published_visibility_idx on public.courses (is_published, visibility) where deleted_at is null;
create index if not exists courses_created_by_idx on public.courses (created_by);

drop trigger if exists trg_courses_updated_at on public.courses;
create trigger trg_courses_updated_at
  before update on public.courses
  for each row execute function public.set_updated_at();

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  code text not null,
  title text not null,
  description text,
  order_index integer not null default 0,
  is_published boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subjects_course_code_unique unique (course_id, code)
);

create index if not exists subjects_course_id_idx on public.subjects (course_id);

drop trigger if exists trg_subjects_updated_at on public.subjects;
create trigger trg_subjects_updated_at
  before update on public.subjects
  for each row execute function public.set_updated_at();

create table if not exists public.chapters (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  title text not null,
  description text,
  chapter_number integer not null default 1,
  estimated_minutes integer not null default 30,
  is_published boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists chapters_subject_id_idx on public.chapters (subject_id);

drop trigger if exists trg_chapters_updated_at on public.chapters;
create trigger trg_chapters_updated_at
  before update on public.chapters
  for each row execute function public.set_updated_at();

create table if not exists public.topics (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  title text not null,
  summary text,
  content_markdown text,
  order_index integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists topics_chapter_id_idx on public.topics (chapter_id);

drop trigger if exists trg_topics_updated_at on public.topics;
create trigger trg_topics_updated_at
  before update on public.topics
  for each row execute function public.set_updated_at();

create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  batch text,
  status text not null default 'active' check (status in ('active', 'completed', 'suspended')),
  progress_percentage numeric(5,2) not null default 0 check (progress_percentage >= 0 and progress_percentage <= 100),
  enrolled_by uuid references public.profiles(id) on delete set null,
  enrolled_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint enrollments_course_student_unique unique (course_id, student_id)
);

create index if not exists enrollments_course_id_idx on public.enrollments (course_id);
create index if not exists enrollments_student_id_idx on public.enrollments (student_id);
create index if not exists enrollments_enrolled_by_idx on public.enrollments (enrolled_by);

create table if not exists public.study_materials (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  course_id uuid not null references public.courses(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  chapter_id uuid references public.chapters(id) on delete set null,
  topic_id uuid references public.topics(id) on delete set null,
  material_type text not null default 'pdf' check (material_type in ('pdf', 'doc', 'slide', 'image', 'link', 'video', 'notes')),
  file_path text,
  file_name text,
  external_url text,
  file_size_bytes bigint,
  is_published boolean not null default true,
  uploaded_by uuid references public.profiles(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists study_materials_course_id_idx on public.study_materials (course_id);
create index if not exists study_materials_subject_id_idx on public.study_materials (subject_id);
create index if not exists study_materials_chapter_id_idx on public.study_materials (chapter_id);
create index if not exists study_materials_topic_id_idx on public.study_materials (topic_id);
create index if not exists study_materials_uploaded_by_idx on public.study_materials (uploaded_by);

drop trigger if exists trg_study_materials_updated_at on public.study_materials;
create trigger trg_study_materials_updated_at
  before update on public.study_materials
  for each row execute function public.set_updated_at();

create table if not exists public.course_announcements (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  body text not null,
  batch text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists course_announcements_course_id_idx on public.course_announcements (course_id);
create index if not exists course_announcements_created_by_idx on public.course_announcements (created_by);

-- ----------------------------------------------------------------------------
-- 3. AI GENERATION JOBS, QUESTION BANK & QUESTION PAPERS
-- ----------------------------------------------------------------------------

create table if not exists public.ai_generation_jobs (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles(id) on delete cascade,
  course_id uuid references public.courses(id) on delete set null,
  subject_id uuid references public.subjects(id) on delete set null,
  chapter_id uuid references public.chapters(id) on delete set null,
  source_file_path text,
  source_file_name text,
  source_mime_type text,
  extracted_text text,
  extraction_method text check (extraction_method in ('pdfjs', 'tesseract_ocr', 'mammoth_docx', 'plain_text', 'multimodal_ai', 'manual')),
  generation_config jsonb not null default '{}'::jsonb,
  generated_questions jsonb not null default '[]'::jsonb,
  approved_count integer not null default 0,
  rejected_count integer not null default 0,
  provider text,
  model text,
  status text not null default 'pending' check (status in ('pending', 'extracting', 'generating', 'review_pending', 'completed', 'failed')),
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ai_generation_jobs_created_by_idx on public.ai_generation_jobs (created_by);
create index if not exists ai_generation_jobs_course_id_idx on public.ai_generation_jobs (course_id);
create index if not exists ai_generation_jobs_subject_id_idx on public.ai_generation_jobs (subject_id);
create index if not exists ai_generation_jobs_chapter_id_idx on public.ai_generation_jobs (chapter_id);
create index if not exists ai_generation_jobs_status_idx on public.ai_generation_jobs (status);

drop trigger if exists trg_ai_generation_jobs_updated_at on public.ai_generation_jobs;
create trigger trg_ai_generation_jobs_updated_at
  before update on public.ai_generation_jobs
  for each row execute function public.set_updated_at();

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  chapter_id uuid references public.chapters(id) on delete set null,
  topic_id uuid references public.topics(id) on delete set null,
  question_type text not null check (question_type in ('mcq', 'multi_select', 'true_false', 'fill_blank', 'short_answer', 'long_answer', 'coding', 'sql', 'image_based')),
  difficulty text not null default 'medium' check (difficulty in ('easy', 'medium', 'hard')),
  question_text text not null,
  image_url text,
  code_snippet text,
  code_language text,
  marks numeric(6,2) not null default 1 check (marks > 0),
  negative_marks numeric(6,2) not null default 0 check (negative_marks >= 0),
  correct_answer text,
  accepted_answers jsonb not null default '[]'::jsonb,
  explanation text,
  reference_material text,
  language text not null default 'English',
  tags text[] not null default '{}',
  source text not null default 'manual' check (source in ('manual', 'ai_extracted', 'ai_generated', 'csv_import')),
  ai_job_id uuid references public.ai_generation_jobs(id) on delete set null,
  is_verified boolean not null default true,
  status text not null default 'published' check (status in ('draft', 'published', 'archived')),
  created_by uuid references public.profiles(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists questions_course_id_idx on public.questions (course_id);
create index if not exists questions_subject_id_idx on public.questions (subject_id);
create index if not exists questions_chapter_id_idx on public.questions (chapter_id);
create index if not exists questions_topic_id_idx on public.questions (topic_id);
create index if not exists questions_ai_job_id_idx on public.questions (ai_job_id);
create index if not exists questions_created_by_idx on public.questions (created_by);
create index if not exists questions_filter_idx on public.questions (question_type, difficulty, status) where deleted_at is null;

drop trigger if exists trg_questions_updated_at on public.questions;
create trigger trg_questions_updated_at
  before update on public.questions
  for each row execute function public.set_updated_at();

create table if not exists public.question_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  option_label text not null,
  option_text text not null,
  image_url text,
  is_correct boolean not null default false,
  order_index integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists question_options_question_id_idx on public.question_options (question_id);

create table if not exists public.question_papers (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  institution_name text not null default 'SYLLABRIX Institute',
  course_id uuid not null references public.courses(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  paper_code text,
  set_label text not null default 'Set A',
  exam_date date,
  duration_minutes integer not null default 90 check (duration_minutes > 0),
  total_marks numeric(8,2) not null default 100,
  instructions text,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_by uuid references public.profiles(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists question_papers_course_id_idx on public.question_papers (course_id);
create index if not exists question_papers_subject_id_idx on public.question_papers (subject_id);
create index if not exists question_papers_created_by_idx on public.question_papers (created_by);

drop trigger if exists trg_question_papers_updated_at on public.question_papers;
create trigger trg_question_papers_updated_at
  before update on public.question_papers
  for each row execute function public.set_updated_at();

create table if not exists public.paper_questions (
  id uuid primary key default gen_random_uuid(),
  paper_id uuid not null references public.question_papers(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  section_title text not null default 'Section A',
  order_index integer not null default 0,
  marks_override numeric(6,2),
  created_at timestamptz not null default now(),
  constraint paper_questions_unique unique (paper_id, question_id)
);

create index if not exists paper_questions_paper_id_idx on public.paper_questions (paper_id);
create index if not exists paper_questions_question_id_idx on public.paper_questions (question_id);

-- ----------------------------------------------------------------------------
-- 4. EXAMINATIONS, ATTEMPTS, ANSWERS & CUSTOM TESTS
-- ----------------------------------------------------------------------------

create table if not exists public.examinations (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  course_id uuid not null references public.courses(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  paper_id uuid references public.question_papers(id) on delete set null,
  semester text,
  batch text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  duration_minutes integer not null check (duration_minutes > 0),
  total_marks numeric(8,2) not null default 100,
  passing_marks numeric(8,2) not null default 40,
  negative_marking_enabled boolean not null default false,
  randomize_questions boolean not null default false,
  randomize_options boolean not null default false,
  max_attempts integer not null default 1 check (max_attempts >= 1),
  result_visibility text not null default 'instant' check (result_visibility in ('instant', 'after_end', 'manual_approval')),
  results_published boolean not null default false,
  instructions text,
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'active', 'completed', 'archived')),
  created_by uuid references public.profiles(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint examinations_dates_check check (ends_at > starts_at)
);

create index if not exists examinations_course_id_idx on public.examinations (course_id);
create index if not exists examinations_subject_id_idx on public.examinations (subject_id);
create index if not exists examinations_paper_id_idx on public.examinations (paper_id);
create index if not exists examinations_created_by_idx on public.examinations (created_by);
create index if not exists examinations_schedule_idx on public.examinations (status, starts_at, ends_at) where deleted_at is null;

drop trigger if exists trg_examinations_updated_at on public.examinations;
create trigger trg_examinations_updated_at
  before update on public.examinations
  for each row execute function public.set_updated_at();

create table if not exists public.examination_questions (
  id uuid primary key default gen_random_uuid(),
  examination_id uuid not null references public.examinations(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  order_index integer not null default 0,
  marks_override numeric(6,2),
  negative_marks_override numeric(6,2),
  constraint examination_questions_unique unique (examination_id, question_id)
);

create index if not exists examination_questions_exam_id_idx on public.examination_questions (examination_id);
create index if not exists examination_questions_question_id_idx on public.examination_questions (question_id);

create table if not exists public.examination_assignments (
  id uuid primary key default gen_random_uuid(),
  examination_id uuid not null references public.examinations(id) on delete cascade,
  student_id uuid references public.students(id) on delete cascade,
  batch text,
  assigned_by uuid references public.profiles(id) on delete set null,
  assigned_at timestamptz not null default now(),
  constraint exam_assignments_target_check check (student_id is not null or batch is not null)
);

create index if not exists exam_assignments_exam_id_idx on public.examination_assignments (examination_id);
create index if not exists exam_assignments_student_id_idx on public.examination_assignments (student_id);
create index if not exists exam_assignments_batch_idx on public.examination_assignments (batch);
create index if not exists exam_assignments_assigned_by_idx on public.examination_assignments (assigned_by);

create table if not exists public.examination_attempts (
  id uuid primary key default gen_random_uuid(),
  examination_id uuid not null references public.examinations(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  attempt_number integer not null default 1,
  question_order uuid[] not null default '{}',
  option_seed text,
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  submitted_at timestamptz,
  status text not null default 'in_progress' check (status in ('in_progress', 'submitted', 'auto_submitted', 'pending_evaluation', 'evaluated')),
  total_marks numeric(8,2) not null default 0,
  obtained_marks numeric(8,2) not null default 0,
  percentage numeric(6,2) not null default 0,
  correct_count integer not null default 0,
  incorrect_count integer not null default 0,
  unanswered_count integer not null default 0,
  time_taken_seconds integer not null default 0,
  passed boolean,
  evaluated_by uuid references public.profiles(id) on delete set null,
  evaluated_at timestamptz,
  admin_remarks text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint examination_attempts_unique unique (examination_id, student_id, attempt_number)
);

create index if not exists exam_attempts_exam_id_idx on public.examination_attempts (examination_id);
create index if not exists exam_attempts_student_id_idx on public.examination_attempts (student_id);
create index if not exists exam_attempts_evaluated_by_idx on public.examination_attempts (evaluated_by);
create index if not exists exam_attempts_status_idx on public.examination_attempts (status);

drop trigger if exists trg_examination_attempts_updated_at on public.examination_attempts;
create trigger trg_examination_attempts_updated_at
  before update on public.examination_attempts
  for each row execute function public.set_updated_at();

create table if not exists public.student_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.examination_attempts(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  selected_option_ids uuid[] not null default '{}',
  answer_text text,
  is_marked_for_review boolean not null default false,
  is_correct boolean,
  marks_awarded numeric(6,2) not null default 0,
  requires_manual_grading boolean not null default false,
  evaluator_feedback text,
  answered_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint student_answers_unique unique (attempt_id, question_id)
);

create index if not exists student_answers_attempt_id_idx on public.student_answers (attempt_id);
create index if not exists student_answers_question_id_idx on public.student_answers (question_id);

drop trigger if exists trg_student_answers_updated_at on public.student_answers;
create trigger trg_student_answers_updated_at
  before update on public.student_answers
  for each row execute function public.set_updated_at();

create table if not exists public.custom_tests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  title text not null,
  mode text not null default 'custom' check (mode in ('custom', 'practice_mcq')),
  course_id uuid references public.courses(id) on delete set null,
  subject_id uuid references public.subjects(id) on delete set null,
  chapter_id uuid references public.chapters(id) on delete set null,
  topic_id uuid references public.topics(id) on delete set null,
  difficulty text check (difficulty in ('easy', 'medium', 'hard', 'mixed')),
  question_types text[] not null default '{}',
  question_ids uuid[] not null default '{}',
  duration_minutes integer not null default 30 check (duration_minutes > 0),
  allow_pause boolean not null default true,
  status text not null default 'in_progress' check (status in ('in_progress', 'paused', 'submitted')),
  started_at timestamptz not null default now(),
  paused_at timestamptz,
  elapsed_seconds integer not null default 0,
  submitted_at timestamptz,
  total_marks numeric(8,2) not null default 0,
  obtained_marks numeric(8,2) not null default 0,
  percentage numeric(6,2) not null default 0,
  correct_count integer not null default 0,
  incorrect_count integer not null default 0,
  unanswered_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists custom_tests_student_id_idx on public.custom_tests (student_id);
create index if not exists custom_tests_course_id_idx on public.custom_tests (course_id);
create index if not exists custom_tests_subject_id_idx on public.custom_tests (subject_id);
create index if not exists custom_tests_chapter_id_idx on public.custom_tests (chapter_id);
create index if not exists custom_tests_topic_id_idx on public.custom_tests (topic_id);

drop trigger if exists trg_custom_tests_updated_at on public.custom_tests;
create trigger trg_custom_tests_updated_at
  before update on public.custom_tests
  for each row execute function public.set_updated_at();

create table if not exists public.custom_test_answers (
  id uuid primary key default gen_random_uuid(),
  custom_test_id uuid not null references public.custom_tests(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  selected_option_ids uuid[] not null default '{}',
  answer_text text,
  is_marked_for_review boolean not null default false,
  is_correct boolean,
  marks_awarded numeric(6,2) not null default 0,
  updated_at timestamptz not null default now(),
  constraint custom_test_answers_unique unique (custom_test_id, question_id)
);

create index if not exists custom_test_answers_test_id_idx on public.custom_test_answers (custom_test_id);
create index if not exists custom_test_answers_question_id_idx on public.custom_test_answers (question_id);

drop trigger if exists trg_custom_test_answers_updated_at on public.custom_test_answers;
create trigger trg_custom_test_answers_updated_at
  before update on public.custom_test_answers
  for each row execute function public.set_updated_at();

create table if not exists public.saved_questions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  notes text,
  created_at timestamptz not null default now(),
  constraint saved_questions_unique unique (student_id, question_id)
);

create index if not exists saved_questions_student_id_idx on public.saved_questions (student_id);
create index if not exists saved_questions_question_id_idx on public.saved_questions (question_id);

-- ----------------------------------------------------------------------------
-- 5. ASSIGNMENTS & SUBMISSIONS
-- ----------------------------------------------------------------------------

create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  instructions text,
  course_id uuid not null references public.courses(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  chapter_id uuid references public.chapters(id) on delete set null,
  batch text,
  due_at timestamptz not null,
  max_marks numeric(6,2) not null default 100 check (max_marks > 0),
  allow_resubmission boolean not null default true,
  allow_late_submission boolean not null default false,
  allowed_file_types text[] not null default array['pdf','docx','png','jpg','jpeg'],
  reference_file_path text,
  reference_file_name text,
  status text not null default 'published' check (status in ('draft', 'published', 'closed')),
  created_by uuid references public.profiles(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists assignments_course_id_idx on public.assignments (course_id);
create index if not exists assignments_subject_id_idx on public.assignments (subject_id);
create index if not exists assignments_chapter_id_idx on public.assignments (chapter_id);
create index if not exists assignments_created_by_idx on public.assignments (created_by);
create index if not exists assignments_due_at_idx on public.assignments (due_at) where deleted_at is null;

drop trigger if exists trg_assignments_updated_at on public.assignments;
create trigger trg_assignments_updated_at
  before update on public.assignments
  for each row execute function public.set_updated_at();

create table if not exists public.assignment_submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  submission_text text,
  file_path text,
  file_name text,
  file_size_bytes bigint,
  mime_type text,
  status text not null default 'submitted' check (status in ('submitted', 'resubmitted', 'graded', 'returned')),
  marks_obtained numeric(6,2),
  feedback text,
  graded_by uuid references public.profiles(id) on delete set null,
  submitted_at timestamptz not null default now(),
  graded_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint assignment_submissions_unique unique (assignment_id, student_id)
);

create index if not exists assignment_submissions_assignment_id_idx on public.assignment_submissions (assignment_id);
create index if not exists assignment_submissions_student_id_idx on public.assignment_submissions (student_id);
create index if not exists assignment_submissions_graded_by_idx on public.assignment_submissions (graded_by);

drop trigger if exists trg_assignment_submissions_updated_at on public.assignment_submissions;
create trigger trg_assignment_submissions_updated_at
  before update on public.assignment_submissions
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. NOTIFICATIONS, EMAILS, AI ASSISTANT, ACHIEVEMENTS, SETTINGS & AUDIT LOGS
-- ----------------------------------------------------------------------------

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  message text not null,
  category text not null default 'system' check (category in ('system', 'course', 'assignment', 'examination', 'result', 'announcement')),
  link text,
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_read_idx on public.notifications (user_id, is_read, created_at desc);

create table if not exists public.email_templates (
  id uuid primary key default gen_random_uuid(),
  template_key text not null unique,
  name text not null,
  subject text not null,
  body_html text not null,
  variables text[] not null default '{}',
  is_active boolean not null default true,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

create index if not exists email_templates_updated_by_idx on public.email_templates (updated_by);

drop trigger if exists trg_email_templates_updated_at on public.email_templates;
create trigger trg_email_templates_updated_at
  before update on public.email_templates
  for each row execute function public.set_updated_at();

create table if not exists public.email_logs (
  id uuid primary key default gen_random_uuid(),
  recipient_user_id uuid references public.profiles(id) on delete set null,
  recipient_email text not null,
  subject text not null,
  body_html text not null,
  body_text text,
  template_key text,
  event_type text not null,
  status text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed', 'cancelled')),
  attempts integer not null default 0,
  max_attempts integer not null default 3,
  provider_message_id text,
  error_message text,
  next_retry_at timestamptz,
  sent_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists email_logs_recipient_user_id_idx on public.email_logs (recipient_user_id);
create index if not exists email_logs_created_by_idx on public.email_logs (created_by);
create index if not exists email_logs_queue_idx on public.email_logs (status, next_retry_at) where status in ('queued', 'failed');
create index if not exists email_logs_created_at_idx on public.email_logs (created_at desc);

drop trigger if exists trg_email_logs_updated_at on public.email_logs;
create trigger trg_email_logs_updated_at
  before update on public.email_logs
  for each row execute function public.set_updated_at();

create table if not exists public.ai_usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  feature text not null check (feature in ('paper_generator', 'study_assistant', 'ocr_extraction', 'practice_generation')),
  provider text not null,
  model text not null,
  prompt_tokens integer not null default 0,
  completion_tokens integer not null default 0,
  total_tokens integer not null default 0,
  status text not null default 'success' check (status in ('success', 'rate_limited', 'error', 'unconfigured')),
  error_message text,
  created_at timestamptz not null default now()
);

create index if not exists ai_usage_logs_user_created_idx on public.ai_usage_logs (user_id, created_at desc);
create index if not exists ai_usage_logs_feature_idx on public.ai_usage_logs (feature);

create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  course_id uuid references public.courses(id) on delete set null,
  title text not null default 'New Study Session',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ai_conversations_user_id_idx on public.ai_conversations (user_id, updated_at desc);
create index if not exists ai_conversations_course_id_idx on public.ai_conversations (course_id);

drop trigger if exists trg_ai_conversations_updated_at on public.ai_conversations;
create trigger trg_ai_conversations_updated_at
  before update on public.ai_conversations
  for each row execute function public.set_updated_at();

create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  attachment_name text,
  attachment_type text,
  provider text,
  model text,
  created_at timestamptz not null default now()
);

create index if not exists ai_messages_conversation_id_idx on public.ai_messages (conversation_id, created_at asc);

create table if not exists public.student_achievements (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  badge_key text not null,
  title text not null,
  description text not null,
  icon text not null default 'award',
  xp_awarded integer not null default 50,
  earned_at timestamptz not null default now(),
  constraint student_achievements_unique unique (student_id, badge_key)
);

create index if not exists student_achievements_student_id_idx on public.student_achievements (student_id);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_user_id uuid references public.profiles(id) on delete set null,
  actor_role text,
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  ip_address text,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_actor_user_id_idx on public.audit_logs (actor_user_id);
create index if not exists audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);
create index if not exists audit_logs_created_at_idx on public.audit_logs (created_at desc);

create table if not exists public.system_settings (
  key text primary key,
  value jsonb not null,
  is_public boolean not null default false,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

create index if not exists system_settings_updated_by_idx on public.system_settings (updated_by);

drop trigger if exists trg_system_settings_updated_at on public.system_settings;
create trigger trg_system_settings_updated_at
  before update on public.system_settings
  for each row execute function public.set_updated_at();

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  subject text not null,
  message text not null,
  status text not null default 'new' check (status in ('new', 'reviewed', 'resolved')),
  created_at timestamptz not null default now()
);

create index if not exists contact_messages_status_idx on public.contact_messages (status, created_at desc);
