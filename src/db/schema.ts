import {
  boolean,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const platformEnum = pgEnum("platform", ["instagram", "facebook"]);
export const socialStatusEnum = pgEnum("social_status", [
  "connected",
  "expired",
  "revoked",
  "error",
]);
export const postStatusEnum = pgEnum("post_status", [
  "draft",
  "scheduled",
  "generating",
  "ready",
  "publishing",
  "published",
  "failed",
]);
export const conversationStatusEnum = pgEnum("conversation_status", [
  "open",
  "pending_human",
  "closed",
]);
export const messageDirectionEnum = pgEnum("message_direction", ["in", "out"]);
export const intentEnum = pgEnum("intent", [
  "spam",
  "support",
  "lead",
  "purchase_ready",
  "unknown",
]);
export const repliedByEnum = pgEnum("replied_by", ["agent", "human"]);
export const leadStageEnum = pgEnum("lead_stage", [
  "new",
  "qualified",
  "hot",
  "won",
  "lost",
]);
export const reportCadenceEnum = pgEnum("report_cadence", [
  "daily",
  "every_2_days",
  "weekly",
]);
export const jobStatusEnum = pgEnum("job_status", [
  "pending",
  "running",
  "succeeded",
  "failed",
]);

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  passwordHash: text("password_hash"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const brands = pgTable("brands", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 200 }).notNull(),
  voicePrompt: text("voice_prompt").notNull().default(""),
  offer: text("offer").notNull().default(""),
  cta: text("cta").notNull().default(""),
  colorsJson: jsonb("colors_json")
    .$type<{ primary?: string; secondary?: string; accent?: string }>()
    .default({}),
  logoUrl: text("logo_url"),
  timezone: varchar("timezone", { length: 64 }).notNull().default("UTC"),
  onboardingComplete: boolean("onboarding_complete").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const socialAccounts = pgTable("social_accounts", {
  id: uuid("id").defaultRandom().primaryKey(),
  brandId: uuid("brand_id")
    .notNull()
    .references(() => brands.id, { onDelete: "cascade" }),
  platform: platformEnum("platform").notNull(),
  externalAccountId: varchar("external_account_id", { length: 128 }),
  pageId: varchar("page_id", { length: 128 }),
  igUserId: varchar("ig_user_id", { length: 128 }),
  accessTokenEncrypted: text("access_token_encrypted").notNull(),
  tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }),
  scopes: text("scopes"),
  status: socialStatusEnum("status").notNull().default("connected"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const posts = pgTable("posts", {
  id: uuid("id").defaultRandom().primaryKey(),
  brandId: uuid("brand_id")
    .notNull()
    .references(() => brands.id, { onDelete: "cascade" }),
  scheduleId: uuid("schedule_id"),
  brief: text("brief").notNull().default(""),
  caption: text("caption"),
  imageUrl: text("image_url"),
  imagePrompt: text("image_prompt"),
  platforms: text("platforms").array().notNull().default(["instagram"]),
  status: postStatusEnum("status").notNull().default("draft"),
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  externalIdsJson: jsonb("external_ids_json")
    .$type<Record<string, string>>()
    .default({}),
  errorMessage: text("error_message"),
  publishAttempts: integer("publish_attempts").notNull().default(0),
  idempotencyKey: varchar("idempotency_key", { length: 128 }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const schedules = pgTable("schedules", {
  id: uuid("id").defaultRandom().primaryKey(),
  brandId: uuid("brand_id")
    .notNull()
    .references(() => brands.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 200 }).notNull(),
  briefTemplate: text("brief_template").notNull(),
  platforms: text("platforms").array().notNull().default(["instagram"]),
  /** One-shot run time (optional if using recurrence) */
  runAt: timestamp("run_at", { withTimezone: true }),
  /** Cron expression, e.g. "0 9 * * *" (optional) */
  cron: varchar("cron", { length: 64 }),
  /** Interval in hours for simple recurrence (optional) */
  intervalHours: integer("interval_hours"),
  nextRunAt: timestamp("next_run_at", { withTimezone: true }),
  isActive: boolean("is_active").notNull().default(true),
  lastRunAt: timestamp("last_run_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const conversations = pgTable("conversations", {
  id: uuid("id").defaultRandom().primaryKey(),
  brandId: uuid("brand_id")
    .notNull()
    .references(() => brands.id, { onDelete: "cascade" }),
  platform: platformEnum("platform").notNull().default("instagram"),
  externalThreadId: varchar("external_thread_id", { length: 256 }).notNull(),
  customerName: varchar("customer_name", { length: 200 }),
  customerHandle: varchar("customer_handle", { length: 200 }),
  status: conversationStatusEnum("status").notNull().default("open"),
  lastMessageAt: timestamp("last_message_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const messages = pgTable("messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  conversationId: uuid("conversation_id")
    .notNull()
    .references(() => conversations.id, { onDelete: "cascade" }),
  direction: messageDirectionEnum("direction").notNull(),
  body: text("body").notNull(),
  externalMessageId: varchar("external_message_id", { length: 256 }),
  intent: intentEnum("intent").default("unknown"),
  isHotLead: boolean("is_hot_lead").notNull().default(false),
  repliedBy: repliedByEnum("replied_by"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const leads = pgTable("leads", {
  id: uuid("id").defaultRandom().primaryKey(),
  brandId: uuid("brand_id")
    .notNull()
    .references(() => brands.id, { onDelete: "cascade" }),
  conversationId: uuid("conversation_id").references(() => conversations.id, {
    onDelete: "set null",
  }),
  messageId: uuid("message_id").references(() => messages.id, {
    onDelete: "set null",
  }),
  score: integer("score").notNull().default(0),
  stage: leadStageEnum("stage").notNull().default("new"),
  summary: text("summary"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const notificationSettings = pgTable("notification_settings", {
  id: uuid("id").defaultRandom().primaryKey(),
  brandId: uuid("brand_id")
    .notNull()
    .references(() => brands.id, { onDelete: "cascade" })
    .unique(),
  telegramChatId: varchar("telegram_chat_id", { length: 64 }),
  reportEmail: varchar("report_email", { length: 320 }),
  reportCadence: reportCadenceEnum("report_cadence")
    .notNull()
    .default("daily"),
  lastReportAt: timestamp("last_report_at", { withTimezone: true }),
  notifyOnPublishFail: boolean("notify_on_publish_fail").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const jobRuns = pgTable("job_runs", {
  id: uuid("id").defaultRandom().primaryKey(),
  type: varchar("type", { length: 64 }).notNull(),
  refId: uuid("ref_id"),
  status: jobStatusEnum("status").notNull().default("pending"),
  payloadJson: jsonb("payload_json").$type<Record<string, unknown>>().default({}),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type User = typeof users.$inferSelect;
export type Brand = typeof brands.$inferSelect;
export type Post = typeof posts.$inferSelect;
export type Schedule = typeof schedules.$inferSelect;
export type Conversation = typeof conversations.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type Lead = typeof leads.$inferSelect;
export type NotificationSettings = typeof notificationSettings.$inferSelect;
