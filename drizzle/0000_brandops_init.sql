CREATE TYPE "public"."platform" AS ENUM('instagram', 'facebook');
CREATE TYPE "public"."post_status" AS ENUM('draft', 'scheduled', 'generating', 'ready', 'publishing', 'published', 'failed');
CREATE TYPE "public"."conversation_status" AS ENUM('open', 'pending_human', 'closed');
CREATE TYPE "public"."message_direction" AS ENUM('in', 'out');
CREATE TYPE "public"."message_intent" AS ENUM('spam', 'support', 'lead', 'purchase_ready', 'unknown');
CREATE TYPE "public"."replied_by" AS ENUM('agent', 'human');
CREATE TYPE "public"."lead_stage" AS ENUM('new', 'qualified', 'hot', 'won', 'lost');
CREATE TYPE "public"."report_cadence" AS ENUM('daily', 'every_2_days', 'weekly');
CREATE TYPE "public"."social_account_status" AS ENUM('connected', 'expired', 'revoked', 'error');
CREATE TYPE "public"."job_run_status" AS ENUM('pending', 'running', 'succeeded', 'failed');

CREATE TABLE "users" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "email" varchar(320) NOT NULL,
  "password_hash" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "users_email_unique" UNIQUE("email")
);

CREATE TABLE "brands" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "name" varchar(200) NOT NULL,
  "voice_prompt" text DEFAULT '' NOT NULL,
  "offer" text DEFAULT '' NOT NULL,
  "cta" text DEFAULT '' NOT NULL,
  "colors_json" jsonb DEFAULT '[]'::jsonb,
  "logo_url" text,
  "timezone" varchar(64) DEFAULT 'UTC' NOT NULL,
  "onboarding_complete" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "social_accounts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "brand_id" uuid NOT NULL,
  "platform" "platform" NOT NULL,
  "external_account_id" varchar(128),
  "page_id" varchar(128),
  "ig_user_id" varchar(128),
  "access_token_encrypted" text NOT NULL,
  "token_expires_at" timestamp with time zone,
  "scopes" text,
  "status" "social_account_status" DEFAULT 'connected' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "posts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "brand_id" uuid NOT NULL,
  "schedule_id" uuid,
  "brief" text DEFAULT '' NOT NULL,
  "caption" text,
  "image_url" text,
  "image_base64" text,
  "image_content_type" varchar(64),
  "image_prompt" text,
  "platforms" text[] DEFAULT ARRAY['instagram']::text[] NOT NULL,
  "status" "post_status" DEFAULT 'draft' NOT NULL,
  "scheduled_at" timestamp with time zone,
  "published_at" timestamp with time zone,
  "external_ids_json" jsonb DEFAULT '{}'::jsonb,
  "error_message" text,
  "publish_attempts" integer DEFAULT 0 NOT NULL,
  "idempotency_key" varchar(128),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "schedules" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "brand_id" uuid NOT NULL,
  "name" varchar(200) NOT NULL,
  "brief_template" text NOT NULL,
  "platforms" text[] DEFAULT ARRAY['instagram']::text[] NOT NULL,
  "run_at" timestamp with time zone,
  "cron_expr" varchar(64),
  "interval_hours" integer,
  "next_run_at" timestamp with time zone,
  "is_active" boolean DEFAULT true NOT NULL,
  "last_run_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "conversations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "brand_id" uuid NOT NULL,
  "platform" "platform" NOT NULL,
  "external_thread_id" varchar(256) NOT NULL,
  "customer_name" varchar(200),
  "customer_handle" varchar(200),
  "status" "conversation_status" DEFAULT 'open' NOT NULL,
  "last_message_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "messages" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "conversation_id" uuid NOT NULL,
  "direction" "message_direction" NOT NULL,
  "body" text NOT NULL,
  "external_message_id" varchar(256),
  "intent" "message_intent" DEFAULT 'unknown',
  "is_hot_lead" boolean DEFAULT false NOT NULL,
  "replied_by" "replied_by",
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "leads" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "brand_id" uuid NOT NULL,
  "conversation_id" uuid,
  "message_id" uuid,
  "score" integer DEFAULT 0 NOT NULL,
  "stage" "lead_stage" DEFAULT 'new' NOT NULL,
  "summary" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "notification_settings" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "brand_id" uuid NOT NULL,
  "telegram_chat_id" varchar(64),
  "report_email" varchar(320),
  "report_cadence" "report_cadence" DEFAULT 'daily' NOT NULL,
  "last_report_at" timestamp with time zone,
  "notify_on_publish_fail" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "notification_settings_brand_id_unique" UNIQUE("brand_id")
);

CREATE TABLE "job_runs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "type" varchar(64) NOT NULL,
  "ref_id" uuid,
  "status" "job_run_status" DEFAULT 'pending' NOT NULL,
  "payload_json" jsonb DEFAULT '{}'::jsonb,
  "error" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "brands" ADD CONSTRAINT "brands_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "social_accounts" ADD CONSTRAINT "social_accounts_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "posts" ADD CONSTRAINT "posts_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "leads" ADD CONSTRAINT "leads_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "leads" ADD CONSTRAINT "leads_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "leads" ADD CONSTRAINT "leads_message_id_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."messages"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;
