# SYLLABRIX — Learn • Practice • Master

An AI-powered Student Learning, Assignment & Examination Management Platform built with **Next.js App Router (TypeScript)**, **Tailwind CSS + Radix/shadcn UI**, **Framer Motion**, **Supabase (PostgreSQL, Auth, Storage, RLS)**, **PDF.js**, **Tesseract.js OCR**, **Nodemailer**, and **Vercel**.

---

## Core Architecture

- **Public Portal**: Landing page, `/features`, `/courses` (live public catalog), `/about`, `/contact`, `/login` (email, username, or student ID), `/register` (toggleable by admin), `/forgot-password`, `/reset-password`, and `/setup` (first-time super-admin bootstrap).
- **Admin Control Centre (`/admin/*`)**:
  - **Dashboard**: Real-time KPIs, Recharts performance trends, recent registrations & exam activity.
  - **Student Management**: Create students with unique IDs & temporary passwords (forced password change on first login), edit, activate/deactivate, reset passwords, bulk CSV import/export, course enrollment, activity inspection.
  - **Curriculum**: Courses (thumbnails, visibility, batches, announcements), Subjects, Chapters, Topics & Private Study Materials (signed URL downloads).
  - **Question Bank**: 9 question types (`mcq`, `multi_select`, `true_false`, `fill_blank`, `short_answer`, `long_answer`, `coding`, `sql`, `image_based`), search/filter, duplicate, CSV import/export.
  - **AI Question Paper Generator**: Upload PDF, scanned PDF, screenshots/images, DOCX, or TXT -> client-side PDF.js + Tesseract.js OCR + Mammoth text extraction -> configurable Gemini/OpenAI generation -> mandatory Admin review & approval gate -> save to bank & export institution-formatted PDF.
  - **Paper Builder & Examinations**: Sectioned papers, shuffled sets (`Set A`, `Set B`), timed exams, randomization, negative marking, attempt limits, manual evaluation, result release controls.
  - **Assignments & Submissions**: Reference files, deadline & resubmission rules, file upload grading & feedback.
  - **Analytics, Email Centre, Audit Logs & Settings**: Course/subject/chapter/question analytics with CSV & PDF exports, SMTP queue with retry handling & HTML templates, immutable audit trail.
- **Student Portal (`/student/*`)**:
  - Personalized dashboard with streaks, XP, achievements, and pending tasks.
  - Enrolled courses, syllabus notes, private material downloads, assignment uploads.
  - Distraction-free Examination Engine with server-anchored countdown timer, question palette, auto-save, mark-for-review, and automatic expiry submission.
  - Custom Practice Test Builder & Quick MCQ Drills (answer keys remain hidden until submission).
  - AI Study Assistant with persistent conversations and PDF/screenshot context.

---

## Local Development Setup

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` and fill in your credentials:
```bash
cp .env.example .env.local
```

Required variables:
- `NEXT_PUBLIC_APP_URL`: `http://localhost:3000` (or your Vercel production URL)
- `NEXT_PUBLIC_SUPABASE_URL`: Your Supabase Project URL
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: Your Supabase Publishable (`sb_publishable_...`) or legacy `anon` key
- `SUPABASE_SECRET_KEY`: Server-only Supabase Secret (`sb_secret_...`) or legacy `service_role` key (**never** prefix with `NEXT_PUBLIC_`)

Optional integrations:
- `ADMIN_BOOTSTRAP_SECRET`: Optional secret token to guard `/setup` during first admin creation
- `AI_PROVIDER`: `auto` | `gemini` | `openai`
- `GEMINI_API_KEY` / `GEMINI_MODEL` (e.g., `gemini-2.5-flash`)
- `OPENAI_API_KEY` / `OPENAI_BASE_URL` / `OPENAI_MODEL` (also supports Groq/OpenRouter)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM_NAME`, `SMTP_FROM_EMAIL`

### 3. Database Migrations & Storage Setup
Run the SQL migration files in `supabase/migrations/` in numeric order inside your Supabase SQL Editor (or via Supabase CLI `supabase db push`):
1. `0001_initial_schema.sql` — 35 normalized tables, indexes, foreign keys & triggers
2. `0002_rls_and_storage.sql` — `private` security-definer helpers, strict RLS policies, auth user trigger & 5 storage buckets (`avatars`, `course-thumbnails`, `course-materials`, `assignment-files`, `ai-documents`)
3. `0003_seed_defaults.sql` — Default `system_settings` and `email_templates`
4. `0004_optimize_rls_policies.sql` — Consolidated RLS policies for zero duplicate policy overhead

### 4. Supabase Auth Redirect URLs
In **Supabase Dashboard → Authentication → URL Configuration**, add:
- **Site URL**: `https://your-domain.vercel.app` (or `http://localhost:3000`)
- **Redirect URLs**:
  - `http://localhost:3000/auth/callback`
  - `https://your-domain.vercel.app/auth/callback`

### 5. Run Locally & Bootstrap First Admin
```bash
npm run dev
```
1. Open `http://localhost:3000/setup` to create the initial Super Administrator account (this route locks automatically once one admin exists).
2. Sign in at `/login` to access `/admin/dashboard`.

---

## Deploying to Vercel

1. Push this repository to **GitHub**.
2. Import the repository in **Vercel**.
3. Configure all environment variables from `.env.example` in **Vercel Project Settings → Environment Variables**.
4. Deploy (`npm run build` runs automatically).
5. Update `NEXT_PUBLIC_APP_URL` and Supabase **Authentication → URL Configuration** with your production Vercel URL.
