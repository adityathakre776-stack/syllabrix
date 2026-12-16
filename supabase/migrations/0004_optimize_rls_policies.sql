-- ============================================================================
-- SYLLABRIX Educational Platform — Consolidate RLS Policies (Zero Duplicate SELECT/UPDATE)
-- ============================================================================

-- PROFILES
drop policy if exists "profiles_admin_all" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own_or_admin"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id or (select private.is_admin()))
  with check ((select auth.uid()) = id or (select private.is_admin()));
create policy "profiles_admin_insert"
  on public.profiles for insert to authenticated
  with check ((select private.is_admin()));
create policy "profiles_admin_delete"
  on public.profiles for delete to authenticated
  using ((select private.is_admin()));

-- STUDENTS
drop policy if exists "students_admin_all" on public.students;
create policy "students_admin_insert" on public.students for insert to authenticated with check ((select private.is_admin()));
create policy "students_admin_update" on public.students for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "students_admin_delete" on public.students for delete to authenticated using ((select private.is_admin()));

-- COURSES
drop policy if exists "courses_admin_all" on public.courses;
create policy "courses_admin_insert" on public.courses for insert to authenticated with check ((select private.is_admin()));
create policy "courses_admin_update" on public.courses for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "courses_admin_delete" on public.courses for delete to authenticated using ((select private.is_admin()));

-- SUBJECTS
drop policy if exists "subjects_admin_all" on public.subjects;
create policy "subjects_admin_insert" on public.subjects for insert to authenticated with check ((select private.is_admin()));
create policy "subjects_admin_update" on public.subjects for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "subjects_admin_delete" on public.subjects for delete to authenticated using ((select private.is_admin()));

-- CHAPTERS
drop policy if exists "chapters_admin_all" on public.chapters;
create policy "chapters_admin_insert" on public.chapters for insert to authenticated with check ((select private.is_admin()));
create policy "chapters_admin_update" on public.chapters for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "chapters_admin_delete" on public.chapters for delete to authenticated using ((select private.is_admin()));

-- TOPICS
drop policy if exists "topics_admin_all" on public.topics;
create policy "topics_admin_insert" on public.topics for insert to authenticated with check ((select private.is_admin()));
create policy "topics_admin_update" on public.topics for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "topics_admin_delete" on public.topics for delete to authenticated using ((select private.is_admin()));

-- ENROLLMENTS
drop policy if exists "enrollments_admin_all" on public.enrollments;
create policy "enrollments_admin_insert" on public.enrollments for insert to authenticated with check ((select private.is_admin()));
create policy "enrollments_admin_update" on public.enrollments for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "enrollments_admin_delete" on public.enrollments for delete to authenticated using ((select private.is_admin()));

-- STUDY MATERIALS
drop policy if exists "study_materials_admin_all" on public.study_materials;
create policy "study_materials_admin_insert" on public.study_materials for insert to authenticated with check ((select private.is_admin()));
create policy "study_materials_admin_update" on public.study_materials for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "study_materials_admin_delete" on public.study_materials for delete to authenticated using ((select private.is_admin()));

-- COURSE ANNOUNCEMENTS
drop policy if exists "course_announcements_admin_all" on public.course_announcements;
create policy "course_announcements_admin_insert" on public.course_announcements for insert to authenticated with check ((select private.is_admin()));
create policy "course_announcements_admin_update" on public.course_announcements for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "course_announcements_admin_delete" on public.course_announcements for delete to authenticated using ((select private.is_admin()));

-- EXAMINATIONS
drop policy if exists "examinations_admin_all" on public.examinations;
create policy "examinations_admin_insert" on public.examinations for insert to authenticated with check ((select private.is_admin()));
create policy "examinations_admin_update" on public.examinations for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "examinations_admin_delete" on public.examinations for delete to authenticated using ((select private.is_admin()));

-- EXAMINATION ASSIGNMENTS
drop policy if exists "examination_assignments_admin_all" on public.examination_assignments;
create policy "examination_assignments_admin_insert" on public.examination_assignments for insert to authenticated with check ((select private.is_admin()));
create policy "examination_assignments_admin_update" on public.examination_assignments for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "examination_assignments_admin_delete" on public.examination_assignments for delete to authenticated using ((select private.is_admin()));

-- EXAMINATION ATTEMPTS
drop policy if exists "examination_attempts_admin_all" on public.examination_attempts;
create policy "examination_attempts_admin_insert" on public.examination_attempts for insert to authenticated with check ((select private.is_admin()));
create policy "examination_attempts_admin_update" on public.examination_attempts for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "examination_attempts_admin_delete" on public.examination_attempts for delete to authenticated using ((select private.is_admin()));

-- STUDENT ANSWERS
drop policy if exists "student_answers_admin_all" on public.student_answers;
create policy "student_answers_admin_insert" on public.student_answers for insert to authenticated with check ((select private.is_admin()));
create policy "student_answers_admin_update" on public.student_answers for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "student_answers_admin_delete" on public.student_answers for delete to authenticated using ((select private.is_admin()));

-- CUSTOM TESTS
drop policy if exists "custom_tests_admin_all" on public.custom_tests;
create policy "custom_tests_admin_insert" on public.custom_tests for insert to authenticated with check ((select private.is_admin()));
create policy "custom_tests_admin_update" on public.custom_tests for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "custom_tests_admin_delete" on public.custom_tests for delete to authenticated using ((select private.is_admin()));

-- CUSTOM TEST ANSWERS
drop policy if exists "custom_test_answers_admin_all" on public.custom_test_answers;
create policy "custom_test_answers_admin_insert" on public.custom_test_answers for insert to authenticated with check ((select private.is_admin()));
create policy "custom_test_answers_admin_update" on public.custom_test_answers for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "custom_test_answers_admin_delete" on public.custom_test_answers for delete to authenticated using ((select private.is_admin()));

-- ASSIGNMENTS
drop policy if exists "assignments_admin_all" on public.assignments;
create policy "assignments_admin_insert" on public.assignments for insert to authenticated with check ((select private.is_admin()));
create policy "assignments_admin_update" on public.assignments for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "assignments_admin_delete" on public.assignments for delete to authenticated using ((select private.is_admin()));

-- ASSIGNMENT SUBMISSIONS
drop policy if exists "assignment_submissions_admin_all" on public.assignment_submissions;
create policy "assignment_submissions_admin_insert" on public.assignment_submissions for insert to authenticated with check ((select private.is_admin()));
create policy "assignment_submissions_admin_update" on public.assignment_submissions for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "assignment_submissions_admin_delete" on public.assignment_submissions for delete to authenticated using ((select private.is_admin()));

-- NOTIFICATIONS
drop policy if exists "notifications_admin_all" on public.notifications;
drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own_or_admin"
  on public.notifications for update to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()))
  with check (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "notifications_admin_insert" on public.notifications for insert to authenticated with check ((select private.is_admin()));
create policy "notifications_admin_delete" on public.notifications for delete to authenticated using ((select private.is_admin()));

-- AI USAGE LOGS
drop policy if exists "ai_usage_logs_admin_all" on public.ai_usage_logs;
create policy "ai_usage_logs_admin_insert" on public.ai_usage_logs for insert to authenticated with check ((select private.is_admin()));
create policy "ai_usage_logs_admin_update" on public.ai_usage_logs for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "ai_usage_logs_admin_delete" on public.ai_usage_logs for delete to authenticated using ((select private.is_admin()));

-- STUDENT ACHIEVEMENTS
drop policy if exists "student_achievements_admin_all" on public.student_achievements;
create policy "student_achievements_admin_insert" on public.student_achievements for insert to authenticated with check ((select private.is_admin()));
create policy "student_achievements_admin_update" on public.student_achievements for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "student_achievements_admin_delete" on public.student_achievements for delete to authenticated using ((select private.is_admin()));

-- SYSTEM SETTINGS
drop policy if exists "system_settings_admin_all" on public.system_settings;
create policy "system_settings_admin_insert" on public.system_settings for insert to authenticated with check ((select private.is_admin()));
create policy "system_settings_admin_update" on public.system_settings for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "system_settings_admin_delete" on public.system_settings for delete to authenticated using ((select private.is_admin()));
