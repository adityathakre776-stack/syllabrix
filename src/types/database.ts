export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      admin_users: {
        Row: {
          admin_code: string | null
          created_at: string
          department: string | null
          id: string
          is_super_admin: boolean
          permissions: NonNullable<Json>
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_code?: string | null
          created_at?: string
          department?: string | null
          id?: string
          is_super_admin?: boolean
          permissions?: NonNullable<Json>
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_code?: string | null
          created_at?: string
          department?: string | null
          id?: string
          is_super_admin?: boolean
          permissions?: NonNullable<Json>
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_users_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_conversations: {
        Row: {
          course_id: string | null
          created_at: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          course_id?: string | null
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          course_id?: string | null
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_conversations_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_conversations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_generation_jobs: {
        Row: {
          approved_count: number
          chapter_id: string | null
          course_id: string | null
          created_at: string
          created_by: string
          error_message: string | null
          extracted_text: string | null
          extraction_method: string | null
          generated_questions: NonNullable<Json>
          generation_config: NonNullable<Json>
          id: string
          model: string | null
          provider: string | null
          rejected_count: number
          source_file_name: string | null
          source_file_path: string | null
          source_mime_type: string | null
          status: string
          subject_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_count?: number
          chapter_id?: string | null
          course_id?: string | null
          created_at?: string
          created_by: string
          error_message?: string | null
          extracted_text?: string | null
          extraction_method?: string | null
          generated_questions?: NonNullable<Json>
          generation_config?: NonNullable<Json>
          id?: string
          model?: string | null
          provider?: string | null
          rejected_count?: number
          source_file_name?: string | null
          source_file_path?: string | null
          source_mime_type?: string | null
          status?: string
          subject_id?: string | null
          updated_at?: string
        }
        Update: {
          approved_count?: number
          chapter_id?: string | null
          course_id?: string | null
          created_at?: string
          created_by?: string
          error_message?: string | null
          extracted_text?: string | null
          extraction_method?: string | null
          generated_questions?: NonNullable<Json>
          generation_config?: NonNullable<Json>
          id?: string
          model?: string | null
          provider?: string | null
          rejected_count?: number
          source_file_name?: string | null
          source_file_path?: string | null
          source_mime_type?: string | null
          status?: string
          subject_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_generation_jobs_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_generation_jobs_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_generation_jobs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_generation_jobs_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_messages: {
        Row: {
          attachment_name: string | null
          attachment_type: string | null
          content: string
          conversation_id: string
          created_at: string
          id: string
          model: string | null
          provider: string | null
          role: string
        }
        ComputedFields: never
        Insert: {
          attachment_name?: string | null
          attachment_type?: string | null
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          model?: string | null
          provider?: string | null
          role: string
        }
        Update: {
          attachment_name?: string | null
          attachment_type?: string | null
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          model?: string | null
          provider?: string | null
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "ai_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_usage_logs: {
        Row: {
          completion_tokens: number
          created_at: string
          error_message: string | null
          feature: string
          id: string
          model: string
          prompt_tokens: number
          provider: string
          status: string
          total_tokens: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completion_tokens?: number
          created_at?: string
          error_message?: string | null
          feature: string
          id?: string
          model: string
          prompt_tokens?: number
          provider: string
          status?: string
          total_tokens?: number
          user_id: string
        }
        Update: {
          completion_tokens?: number
          created_at?: string
          error_message?: string | null
          feature?: string
          id?: string
          model?: string
          prompt_tokens?: number
          provider?: string
          status?: string
          total_tokens?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      assignment_submissions: {
        Row: {
          assignment_id: string
          feedback: string | null
          file_name: string | null
          file_path: string | null
          file_size_bytes: number | null
          graded_at: string | null
          graded_by: string | null
          id: string
          marks_obtained: number | null
          mime_type: string | null
          status: string
          student_id: string
          submission_text: string | null
          submitted_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignment_id: string
          feedback?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size_bytes?: number | null
          graded_at?: string | null
          graded_by?: string | null
          id?: string
          marks_obtained?: number | null
          mime_type?: string | null
          status?: string
          student_id: string
          submission_text?: string | null
          submitted_at?: string
          updated_at?: string
        }
        Update: {
          assignment_id?: string
          feedback?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size_bytes?: number | null
          graded_at?: string | null
          graded_by?: string | null
          id?: string
          marks_obtained?: number | null
          mime_type?: string | null
          status?: string
          student_id?: string
          submission_text?: string | null
          submitted_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignment_submissions_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignment_submissions_graded_by_fkey"
            columns: ["graded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignment_submissions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      assignments: {
        Row: {
          allow_late_submission: boolean
          allow_resubmission: boolean
          allowed_file_types: string[]
          batch: string | null
          chapter_id: string | null
          course_id: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          description: string | null
          due_at: string
          id: string
          instructions: string | null
          max_marks: number
          reference_file_name: string | null
          reference_file_path: string | null
          status: string
          subject_id: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_late_submission?: boolean
          allow_resubmission?: boolean
          allowed_file_types?: string[]
          batch?: string | null
          chapter_id?: string | null
          course_id: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          description?: string | null
          due_at: string
          id?: string
          instructions?: string | null
          max_marks?: number
          reference_file_name?: string | null
          reference_file_path?: string | null
          status?: string
          subject_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          allow_late_submission?: boolean
          allow_resubmission?: boolean
          allowed_file_types?: string[]
          batch?: string | null
          chapter_id?: string | null
          course_id?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          description?: string | null
          due_at?: string
          id?: string
          instructions?: string | null
          max_marks?: number
          reference_file_name?: string | null
          reference_file_path?: string | null
          status?: string
          subject_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignments_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_role: string | null
          actor_user_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: number
          ip_address: string | null
          metadata: NonNullable<Json>
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_role?: string | null
          actor_user_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: never
          ip_address?: string | null
          metadata?: NonNullable<Json>
          user_agent?: string | null
        }
        Update: {
          action?: string
          actor_role?: string | null
          actor_user_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: never
          ip_address?: string | null
          metadata?: NonNullable<Json>
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chapters: {
        Row: {
          chapter_number: number
          created_at: string
          deleted_at: string | null
          description: string | null
          estimated_minutes: number
          id: string
          is_published: boolean
          subject_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          chapter_number?: number
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          estimated_minutes?: number
          id?: string
          is_published?: boolean
          subject_id: string
          title: string
          updated_at?: string
        }
        Update: {
          chapter_number?: number
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          estimated_minutes?: number
          id?: string
          is_published?: boolean
          subject_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chapters_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_messages: {
        Row: {
          created_at: string
          email: string
          id: string
          message: string
          name: string
          status: string
          subject: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          message: string
          name: string
          status?: string
          subject: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          message?: string
          name?: string
          status?: string
          subject?: string
        }
        Relationships: []
      }
      course_announcements: {
        Row: {
          batch: string | null
          body: string
          course_id: string
          created_at: string
          created_by: string | null
          id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          batch?: string | null
          body: string
          course_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          title: string
        }
        Update: {
          batch?: string | null
          body?: string
          course_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_announcements_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_announcements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          branch: string | null
          code: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          description: string | null
          id: string
          instructor_email: string | null
          instructor_name: string | null
          is_published: boolean
          semester: string | null
          slug: string
          target_batches: string[]
          thumbnail_url: string | null
          title: string
          updated_at: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          branch?: string | null
          code: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          description?: string | null
          id?: string
          instructor_email?: string | null
          instructor_name?: string | null
          is_published?: boolean
          semester?: string | null
          slug: string
          target_batches?: string[]
          thumbnail_url?: string | null
          title: string
          updated_at?: string
          visibility?: string
        }
        Update: {
          branch?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          description?: string | null
          id?: string
          instructor_email?: string | null
          instructor_name?: string | null
          is_published?: boolean
          semester?: string | null
          slug?: string
          target_batches?: string[]
          thumbnail_url?: string | null
          title?: string
          updated_at?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "courses_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_test_answers: {
        Row: {
          answer_text: string | null
          custom_test_id: string
          id: string
          is_correct: boolean | null
          is_marked_for_review: boolean
          marks_awarded: number
          question_id: string
          selected_option_ids: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer_text?: string | null
          custom_test_id: string
          id?: string
          is_correct?: boolean | null
          is_marked_for_review?: boolean
          marks_awarded?: number
          question_id: string
          selected_option_ids?: string[]
          updated_at?: string
        }
        Update: {
          answer_text?: string | null
          custom_test_id?: string
          id?: string
          is_correct?: boolean | null
          is_marked_for_review?: boolean
          marks_awarded?: number
          question_id?: string
          selected_option_ids?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "custom_test_answers_custom_test_id_fkey"
            columns: ["custom_test_id"]
            isOneToOne: false
            referencedRelation: "custom_tests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custom_test_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_tests: {
        Row: {
          allow_pause: boolean
          chapter_id: string | null
          correct_count: number
          course_id: string | null
          created_at: string
          difficulty: string | null
          duration_minutes: number
          elapsed_seconds: number
          id: string
          incorrect_count: number
          mode: string
          obtained_marks: number
          paused_at: string | null
          percentage: number
          question_ids: string[]
          question_types: string[]
          started_at: string
          status: string
          student_id: string
          subject_id: string | null
          submitted_at: string | null
          title: string
          topic_id: string | null
          total_marks: number
          unanswered_count: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_pause?: boolean
          chapter_id?: string | null
          correct_count?: number
          course_id?: string | null
          created_at?: string
          difficulty?: string | null
          duration_minutes?: number
          elapsed_seconds?: number
          id?: string
          incorrect_count?: number
          mode?: string
          obtained_marks?: number
          paused_at?: string | null
          percentage?: number
          question_ids?: string[]
          question_types?: string[]
          started_at?: string
          status?: string
          student_id: string
          subject_id?: string | null
          submitted_at?: string | null
          title: string
          topic_id?: string | null
          total_marks?: number
          unanswered_count?: number
          updated_at?: string
        }
        Update: {
          allow_pause?: boolean
          chapter_id?: string | null
          correct_count?: number
          course_id?: string | null
          created_at?: string
          difficulty?: string | null
          duration_minutes?: number
          elapsed_seconds?: number
          id?: string
          incorrect_count?: number
          mode?: string
          obtained_marks?: number
          paused_at?: string | null
          percentage?: number
          question_ids?: string[]
          question_types?: string[]
          started_at?: string
          status?: string
          student_id?: string
          subject_id?: string | null
          submitted_at?: string | null
          title?: string
          topic_id?: string | null
          total_marks?: number
          unanswered_count?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "custom_tests_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custom_tests_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custom_tests_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custom_tests_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "custom_tests_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      email_logs: {
        Row: {
          attempts: number
          body_html: string
          body_text: string | null
          created_at: string
          created_by: string | null
          error_message: string | null
          event_type: string
          id: string
          max_attempts: number
          next_retry_at: string | null
          provider_message_id: string | null
          recipient_email: string
          recipient_user_id: string | null
          sent_at: string | null
          status: string
          subject: string
          template_key: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          body_html: string
          body_text?: string | null
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          event_type: string
          id?: string
          max_attempts?: number
          next_retry_at?: string | null
          provider_message_id?: string | null
          recipient_email: string
          recipient_user_id?: string | null
          sent_at?: string | null
          status?: string
          subject: string
          template_key?: string | null
          updated_at?: string
        }
        Update: {
          attempts?: number
          body_html?: string
          body_text?: string | null
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          event_type?: string
          id?: string
          max_attempts?: number
          next_retry_at?: string | null
          provider_message_id?: string | null
          recipient_email?: string
          recipient_user_id?: string | null
          sent_at?: string | null
          status?: string
          subject?: string
          template_key?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_logs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_logs_recipient_user_id_fkey"
            columns: ["recipient_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      email_templates: {
        Row: {
          body_html: string
          id: string
          is_active: boolean
          name: string
          subject: string
          template_key: string
          updated_at: string
          updated_by: string | null
          variables: string[]
        }
        ComputedFields: never
        Insert: {
          body_html: string
          id?: string
          is_active?: boolean
          name: string
          subject: string
          template_key: string
          updated_at?: string
          updated_by?: string | null
          variables?: string[]
        }
        Update: {
          body_html?: string
          id?: string
          is_active?: boolean
          name?: string
          subject?: string
          template_key?: string
          updated_at?: string
          updated_by?: string | null
          variables?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "email_templates_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      enrollments: {
        Row: {
          batch: string | null
          completed_at: string | null
          course_id: string
          enrolled_at: string
          enrolled_by: string | null
          id: string
          progress_percentage: number
          status: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          batch?: string | null
          completed_at?: string | null
          course_id: string
          enrolled_at?: string
          enrolled_by?: string | null
          id?: string
          progress_percentage?: number
          status?: string
          student_id: string
        }
        Update: {
          batch?: string | null
          completed_at?: string | null
          course_id?: string
          enrolled_at?: string
          enrolled_by?: string | null
          id?: string
          progress_percentage?: number
          status?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "enrollments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollments_enrolled_by_fkey"
            columns: ["enrolled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      examination_assignments: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          batch: string | null
          examination_id: string
          id: string
          student_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          assigned_by?: string | null
          batch?: string | null
          examination_id: string
          id?: string
          student_id?: string | null
        }
        Update: {
          assigned_at?: string
          assigned_by?: string | null
          batch?: string | null
          examination_id?: string
          id?: string
          student_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "examination_assignments_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "examination_assignments_examination_id_fkey"
            columns: ["examination_id"]
            isOneToOne: false
            referencedRelation: "examinations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "examination_assignments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      examination_attempts: {
        Row: {
          admin_remarks: string | null
          attempt_number: number
          correct_count: number
          created_at: string
          evaluated_at: string | null
          evaluated_by: string | null
          examination_id: string
          expires_at: string
          id: string
          incorrect_count: number
          obtained_marks: number
          option_seed: string | null
          passed: boolean | null
          percentage: number
          question_order: string[]
          started_at: string
          status: string
          student_id: string
          submitted_at: string | null
          time_taken_seconds: number
          total_marks: number
          unanswered_count: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_remarks?: string | null
          attempt_number?: number
          correct_count?: number
          created_at?: string
          evaluated_at?: string | null
          evaluated_by?: string | null
          examination_id: string
          expires_at: string
          id?: string
          incorrect_count?: number
          obtained_marks?: number
          option_seed?: string | null
          passed?: boolean | null
          percentage?: number
          question_order?: string[]
          started_at?: string
          status?: string
          student_id: string
          submitted_at?: string | null
          time_taken_seconds?: number
          total_marks?: number
          unanswered_count?: number
          updated_at?: string
        }
        Update: {
          admin_remarks?: string | null
          attempt_number?: number
          correct_count?: number
          created_at?: string
          evaluated_at?: string | null
          evaluated_by?: string | null
          examination_id?: string
          expires_at?: string
          id?: string
          incorrect_count?: number
          obtained_marks?: number
          option_seed?: string | null
          passed?: boolean | null
          percentage?: number
          question_order?: string[]
          started_at?: string
          status?: string
          student_id?: string
          submitted_at?: string | null
          time_taken_seconds?: number
          total_marks?: number
          unanswered_count?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "examination_attempts_evaluated_by_fkey"
            columns: ["evaluated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "examination_attempts_examination_id_fkey"
            columns: ["examination_id"]
            isOneToOne: false
            referencedRelation: "examinations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "examination_attempts_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      examination_questions: {
        Row: {
          examination_id: string
          id: string
          marks_override: number | null
          negative_marks_override: number | null
          order_index: number
          question_id: string
        }
        ComputedFields: never
        Insert: {
          examination_id: string
          id?: string
          marks_override?: number | null
          negative_marks_override?: number | null
          order_index?: number
          question_id: string
        }
        Update: {
          examination_id?: string
          id?: string
          marks_override?: number | null
          negative_marks_override?: number | null
          order_index?: number
          question_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "examination_questions_examination_id_fkey"
            columns: ["examination_id"]
            isOneToOne: false
            referencedRelation: "examinations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "examination_questions_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      examinations: {
        Row: {
          batch: string | null
          course_id: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          description: string | null
          duration_minutes: number
          ends_at: string
          id: string
          instructions: string | null
          max_attempts: number
          negative_marking_enabled: boolean
          paper_id: string | null
          passing_marks: number
          randomize_options: boolean
          randomize_questions: boolean
          result_visibility: string
          results_published: boolean
          semester: string | null
          starts_at: string
          status: string
          subject_id: string | null
          title: string
          total_marks: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch?: string | null
          course_id: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          description?: string | null
          duration_minutes: number
          ends_at: string
          id?: string
          instructions?: string | null
          max_attempts?: number
          negative_marking_enabled?: boolean
          paper_id?: string | null
          passing_marks?: number
          randomize_options?: boolean
          randomize_questions?: boolean
          result_visibility?: string
          results_published?: boolean
          semester?: string | null
          starts_at: string
          status?: string
          subject_id?: string | null
          title: string
          total_marks?: number
          updated_at?: string
        }
        Update: {
          batch?: string | null
          course_id?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          description?: string | null
          duration_minutes?: number
          ends_at?: string
          id?: string
          instructions?: string | null
          max_attempts?: number
          negative_marking_enabled?: boolean
          paper_id?: string | null
          passing_marks?: number
          randomize_options?: boolean
          randomize_questions?: boolean
          result_visibility?: string
          results_published?: boolean
          semester?: string | null
          starts_at?: string
          status?: string
          subject_id?: string | null
          title?: string
          total_marks?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "examinations_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "examinations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "examinations_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "question_papers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "examinations_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          category: string
          created_at: string
          id: string
          is_read: boolean
          link: string | null
          message: string
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          id?: string
          is_read?: boolean
          link?: string | null
          message: string
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          is_read?: boolean
          link?: string | null
          message?: string
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      paper_questions: {
        Row: {
          created_at: string
          id: string
          marks_override: number | null
          order_index: number
          paper_id: string
          question_id: string
          section_title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          marks_override?: number | null
          order_index?: number
          paper_id: string
          question_id: string
          section_title?: string
        }
        Update: {
          created_at?: string
          id?: string
          marks_override?: number | null
          order_index?: number
          paper_id?: string
          question_id?: string
          section_title?: string
        }
        Relationships: [
          {
            foreignKeyName: "paper_questions_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "question_papers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "paper_questions_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          is_active: boolean
          last_login_at: string | null
          must_change_password: boolean
          phone: string | null
          role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email: string
          full_name: string
          id: string
          is_active?: boolean
          last_login_at?: string | null
          must_change_password?: boolean
          phone?: string | null
          role?: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          is_active?: boolean
          last_login_at?: string | null
          must_change_password?: boolean
          phone?: string | null
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      question_options: {
        Row: {
          created_at: string
          id: string
          image_url: string | null
          is_correct: boolean
          option_label: string
          option_text: string
          order_index: number
          question_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          image_url?: string | null
          is_correct?: boolean
          option_label: string
          option_text: string
          order_index?: number
          question_id: string
        }
        Update: {
          created_at?: string
          id?: string
          image_url?: string | null
          is_correct?: boolean
          option_label?: string
          option_text?: string
          order_index?: number
          question_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_options_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      question_papers: {
        Row: {
          course_id: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          duration_minutes: number
          exam_date: string | null
          id: string
          institution_name: string
          instructions: string | null
          paper_code: string | null
          set_label: string
          status: string
          subject_id: string
          title: string
          total_marks: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          duration_minutes?: number
          exam_date?: string | null
          id?: string
          institution_name?: string
          instructions?: string | null
          paper_code?: string | null
          set_label?: string
          status?: string
          subject_id: string
          title: string
          total_marks?: number
          updated_at?: string
        }
        Update: {
          course_id?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          duration_minutes?: number
          exam_date?: string | null
          id?: string
          institution_name?: string
          instructions?: string | null
          paper_code?: string | null
          set_label?: string
          status?: string
          subject_id?: string
          title?: string
          total_marks?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_papers_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "question_papers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "question_papers_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      questions: {
        Row: {
          accepted_answers: NonNullable<Json>
          ai_job_id: string | null
          chapter_id: string | null
          code_language: string | null
          code_snippet: string | null
          correct_answer: string | null
          course_id: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          difficulty: string
          explanation: string | null
          id: string
          image_url: string | null
          is_verified: boolean
          language: string
          marks: number
          negative_marks: number
          question_text: string
          question_type: string
          reference_material: string | null
          source: string
          status: string
          subject_id: string
          tags: string[]
          topic_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_answers?: NonNullable<Json>
          ai_job_id?: string | null
          chapter_id?: string | null
          code_language?: string | null
          code_snippet?: string | null
          correct_answer?: string | null
          course_id: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          difficulty?: string
          explanation?: string | null
          id?: string
          image_url?: string | null
          is_verified?: boolean
          language?: string
          marks?: number
          negative_marks?: number
          question_text: string
          question_type: string
          reference_material?: string | null
          source?: string
          status?: string
          subject_id: string
          tags?: string[]
          topic_id?: string | null
          updated_at?: string
        }
        Update: {
          accepted_answers?: NonNullable<Json>
          ai_job_id?: string | null
          chapter_id?: string | null
          code_language?: string | null
          code_snippet?: string | null
          correct_answer?: string | null
          course_id?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          difficulty?: string
          explanation?: string | null
          id?: string
          image_url?: string | null
          is_verified?: boolean
          language?: string
          marks?: number
          negative_marks?: number
          question_text?: string
          question_type?: string
          reference_material?: string | null
          source?: string
          status?: string
          subject_id?: string
          tags?: string[]
          topic_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "questions_ai_job_id_fkey"
            columns: ["ai_job_id"]
            isOneToOne: false
            referencedRelation: "ai_generation_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questions_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questions_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questions_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questions_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_questions: {
        Row: {
          created_at: string
          id: string
          notes: string | null
          question_id: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          notes?: string | null
          question_id: string
          student_id: string
        }
        Update: {
          created_at?: string
          id?: string
          notes?: string | null
          question_id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_questions_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_questions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_achievements: {
        Row: {
          badge_key: string
          description: string
          earned_at: string
          icon: string
          id: string
          student_id: string
          title: string
          xp_awarded: number
        }
        ComputedFields: never
        Insert: {
          badge_key: string
          description: string
          earned_at?: string
          icon?: string
          id?: string
          student_id: string
          title: string
          xp_awarded?: number
        }
        Update: {
          badge_key?: string
          description?: string
          earned_at?: string
          icon?: string
          id?: string
          student_id?: string
          title?: string
          xp_awarded?: number
        }
        Relationships: [
          {
            foreignKeyName: "student_achievements_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_answers: {
        Row: {
          answer_text: string | null
          answered_at: string
          attempt_id: string
          evaluator_feedback: string | null
          id: string
          is_correct: boolean | null
          is_marked_for_review: boolean
          marks_awarded: number
          question_id: string
          requires_manual_grading: boolean
          selected_option_ids: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer_text?: string | null
          answered_at?: string
          attempt_id: string
          evaluator_feedback?: string | null
          id?: string
          is_correct?: boolean | null
          is_marked_for_review?: boolean
          marks_awarded?: number
          question_id: string
          requires_manual_grading?: boolean
          selected_option_ids?: string[]
          updated_at?: string
        }
        Update: {
          answer_text?: string | null
          answered_at?: string
          attempt_id?: string
          evaluator_feedback?: string | null
          id?: string
          is_correct?: boolean | null
          is_marked_for_review?: boolean
          marks_awarded?: number
          question_id?: string
          requires_manual_grading?: boolean
          selected_option_ids?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_answers_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "examination_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      students: {
        Row: {
          batch: string | null
          branch: string | null
          created_at: string
          deleted_at: string | null
          enrollment_number: string | null
          guardian_email: string | null
          id: string
          is_active: boolean
          last_activity_date: string | null
          longest_streak: number
          semester: string | null
          streak_days: number
          student_id_code: string
          total_xp: number
          updated_at: string
          user_id: string
          username: string
        }
        ComputedFields: never
        Insert: {
          batch?: string | null
          branch?: string | null
          created_at?: string
          deleted_at?: string | null
          enrollment_number?: string | null
          guardian_email?: string | null
          id?: string
          is_active?: boolean
          last_activity_date?: string | null
          longest_streak?: number
          semester?: string | null
          streak_days?: number
          student_id_code: string
          total_xp?: number
          updated_at?: string
          user_id: string
          username: string
        }
        Update: {
          batch?: string | null
          branch?: string | null
          created_at?: string
          deleted_at?: string | null
          enrollment_number?: string | null
          guardian_email?: string | null
          id?: string
          is_active?: boolean
          last_activity_date?: string | null
          longest_streak?: number
          semester?: string | null
          streak_days?: number
          student_id_code?: string
          total_xp?: number
          updated_at?: string
          user_id?: string
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "students_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      study_materials: {
        Row: {
          chapter_id: string | null
          course_id: string
          created_at: string
          deleted_at: string | null
          description: string | null
          external_url: string | null
          file_name: string | null
          file_path: string | null
          file_size_bytes: number | null
          id: string
          is_published: boolean
          material_type: string
          subject_id: string | null
          title: string
          topic_id: string | null
          updated_at: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          chapter_id?: string | null
          course_id: string
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          external_url?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size_bytes?: number | null
          id?: string
          is_published?: boolean
          material_type?: string
          subject_id?: string | null
          title: string
          topic_id?: string | null
          updated_at?: string
          uploaded_by?: string | null
        }
        Update: {
          chapter_id?: string | null
          course_id?: string
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          external_url?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size_bytes?: number | null
          id?: string
          is_published?: boolean
          material_type?: string
          subject_id?: string | null
          title?: string
          topic_id?: string | null
          updated_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "study_materials_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "study_materials_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "study_materials_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "study_materials_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "study_materials_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subjects: {
        Row: {
          code: string
          course_id: string
          created_at: string
          deleted_at: string | null
          description: string | null
          id: string
          is_published: boolean
          order_index: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          course_id: string
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          id?: string
          is_published?: boolean
          order_index?: number
          title: string
          updated_at?: string
        }
        Update: {
          code?: string
          course_id?: string
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          id?: string
          is_published?: boolean
          order_index?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subjects_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      system_settings: {
        Row: {
          is_public: boolean
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          is_public?: boolean
          key: string
          updated_at?: string
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          is_public?: boolean
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "system_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      topics: {
        Row: {
          chapter_id: string
          content_markdown: string | null
          created_at: string
          id: string
          is_published: boolean
          order_index: number
          summary: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          chapter_id: string
          content_markdown?: string | null
          created_at?: string
          id?: string
          is_published?: boolean
          order_index?: number
          summary?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          chapter_id?: string
          content_markdown?: string | null
          created_at?: string
          id?: string
          is_published?: boolean
          order_index?: number
          summary?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "topics_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const

