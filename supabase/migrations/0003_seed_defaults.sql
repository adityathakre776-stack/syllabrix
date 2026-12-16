-- ============================================================================
-- SYLLABRIX Educational Platform — Default Settings & Email Templates Seed
-- ============================================================================

insert into public.system_settings (key, value, is_public)
values
  ('institution_name', '"SYLLABRIX Academy"'::jsonb, true),
  ('tagline', '"Learn • Practice • Master"'::jsonb, true),
  ('allow_student_registration', 'true'::jsonb, true),
  ('require_email_verification', 'false'::jsonb, false),
  ('default_ai_provider', '"auto"'::jsonb, false),
  ('ai_daily_student_quota', '30'::jsonb, false),
  ('ai_daily_admin_quota', '200'::jsonb, false),
  ('default_exam_instructions', '"Read every question carefully. Do not refresh or leave the examination window during the active timer. Responses auto-save periodically and auto-submit when time expires."'::jsonb, true),
  ('support_email', '"support@syllabrix.edu"'::jsonb, true)
on conflict (key) do nothing;

insert into public.email_templates (template_key, name, subject, body_html, variables, is_active)
values
  (
    'student_welcome',
    'Student Account Created / Welcome',
    'Welcome to {{institution_name}} — Your SYLLABRIX Credentials',
    '<div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;"><h2 style="color:#0f172a;margin-top:0;">Welcome to SYLLABRIX, {{student_name}}!</h2><p style="color:#334155;line-height:1.6;">Your student account has been provisioned on <strong>{{institution_name}}</strong>.</p><div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:16px;margin:16px 0;"><p style="margin:4px 0;"><strong>Student ID:</strong> {{student_id}}</p><p style="margin:4px 0;"><strong>Username:</strong> {{username}}</p><p style="margin:4px 0;"><strong>Login Email:</strong> {{email}}</p><p style="margin:4px 0;"><strong>Temporary Password:</strong> {{temp_password}}</p></div><p style="color:#475569;font-size:14px;">For your security, you will be prompted to change your temporary password on first login.</p><a href="{{login_url}}" style="display:inline-block;background:#1e3a8a;color:#ffffff;padding:10px 20px;border-radius:8px;text-decoration:none;font-weight:600;margin-top:8px;">Sign In to SYLLABRIX</a></div>',
    array['institution_name','student_name','student_id','username','email','temp_password','login_url'],
    true
  ),
  (
    'password_reset',
    'Password Reset Notification',
    '{{institution_name}} — Your Password Has Been Reset',
    '<div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;"><h2 style="color:#0f172a;">Password Reset</h2><p style="color:#334155;">Hello {{student_name}},</p><p style="color:#334155;">An administrator has reset your account password. Use the temporary password below to log in and set a new password immediately:</p><div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:14px;margin:14px 0;"><strong>Temporary Password:</strong> {{temp_password}}</div><a href="{{login_url}}" style="display:inline-block;background:#1e3a8a;color:#ffffff;padding:10px 20px;border-radius:8px;text-decoration:none;font-weight:600;">Log In Now</a></div>',
    array['institution_name','student_name','temp_password','login_url'],
    true
  ),
  (
    'course_assigned',
    'New Course Assignment',
    'Enrolled in {{course_title}} — {{institution_name}}',
    '<div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;"><h2 style="color:#0f172a;">New Course Assigned</h2><p style="color:#334155;">Hi {{student_name}}, you have been enrolled in <strong>{{course_title}}</strong> ({{course_code}}).</p><p style="color:#475569;">Access your subjects, chapters, study materials, and practice tests from your dashboard.</p><a href="{{course_url}}" style="display:inline-block;background:#4f46e5;color:#ffffff;padding:10px 20px;border-radius:8px;text-decoration:none;font-weight:600;">Open Course</a></div>',
    array['institution_name','student_name','course_title','course_code','course_url'],
    true
  ),
  (
    'assignment_published',
    'New Assignment & Deadline Notice',
    'New Assignment: {{assignment_title}} (Due {{due_date}})',
    '<div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;"><h2 style="color:#0f172a;">New Assignment Posted</h2><p style="color:#334155;">Hi {{student_name}}, a new assignment <strong>{{assignment_title}}</strong> has been published for <strong>{{course_title}}</strong>.</p><p style="color:#334155;"><strong>Deadline:</strong> {{due_date}} | <strong>Max Marks:</strong> {{max_marks}}</p><a href="{{assignment_url}}" style="display:inline-block;background:#1e3a8a;color:#ffffff;padding:10px 20px;border-radius:8px;text-decoration:none;font-weight:600;">View Assignment</a></div>',
    array['institution_name','student_name','assignment_title','course_title','due_date','max_marks','assignment_url'],
    true
  ),
  (
    'exam_announcement',
    'Examination Scheduled / Reminder',
    'Examination Notice: {{exam_title}}',
    '<div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;"><h2 style="color:#0f172a;">Examination Scheduled</h2><p style="color:#334155;">Hi {{student_name}}, you have been scheduled for <strong>{{exam_title}}</strong>.</p><div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:14px;margin:14px 0;"><p style="margin:4px 0;"><strong>Window:</strong> {{starts_at}} — {{ends_at}}</p><p style="margin:4px 0;"><strong>Duration:</strong> {{duration_minutes}} minutes</p><p style="margin:4px 0;"><strong>Total Marks:</strong> {{total_marks}}</p></div><a href="{{exam_url}}" style="display:inline-block;background:#1e3a8a;color:#ffffff;padding:10px 20px;border-radius:8px;text-decoration:none;font-weight:600;">Go to Examinations</a></div>',
    array['institution_name','student_name','exam_title','starts_at','ends_at','duration_minutes','total_marks','exam_url'],
    true
  ),
  (
    'result_published',
    'Examination Result Published',
    'Result Published: {{exam_title}} — {{institution_name}}',
    '<div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;"><h2 style="color:#0f172a;">Your Result is Ready</h2><p style="color:#334155;">Hi {{student_name}}, results for <strong>{{exam_title}}</strong> have been published.</p><div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:14px;margin:14px 0;"><p style="margin:4px 0;"><strong>Score:</strong> {{obtained_marks}} / {{total_marks}} ({{percentage}}%)</p><p style="margin:4px 0;"><strong>Status:</strong> {{result_status}}</p></div><a href="{{result_url}}" style="display:inline-block;background:#4f46e5;color:#ffffff;padding:10px 20px;border-radius:8px;text-decoration:none;font-weight:600;">View Detailed Breakdown</a></div>',
    array['institution_name','student_name','exam_title','obtained_marks','total_marks','percentage','result_status','result_url'],
    true
  ),
  (
    'admin_announcement',
    'General Announcement',
    '{{subject}} — {{institution_name}}',
    '<div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;"><h2 style="color:#0f172a;">{{subject}}</h2><p style="color:#334155;line-height:1.6;">{{message}}</p><hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;" /><p style="color:#64748b;font-size:12px;">Sent via {{institution_name}} — SYLLABRIX Platform</p></div>',
    array['institution_name','subject','message'],
    true
  )
on conflict (template_key) do nothing;
