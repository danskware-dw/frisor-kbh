import { sql } from "drizzle-orm";
import {
  boolean,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  index,
  uniqueIndex,
  check,
} from "drizzle-orm/pg-core";

// ── Enums ──────────────────────────────────────────────────────────────────────

export const bookingStatusEnum = pgEnum("booking_status", [
  "confirmed",
  "pending",
  "cancelled",
  "completed",
]);

export const userRoleEnum = pgEnum("user_role", ["admin", "manager"]);

export const emailTypeEnum = pgEnum("email_type", [
  "booking_confirmation",
  "booking_cancelled",
  "booking_rescheduled",
]);

export const emailStatusEnum = pgEnum("email_status", [
  "pending",
  "sent",
  "failed",
]);

// ── Tables ─────────────────────────────────────────────────────────────────────

export const salonClosures = pgTable("salon_closures", {
  date: text("date").primaryKey(),
  message: text("message").notNull().default(""),
}).enableRLS();

export const categories = pgTable("categories", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
}).enableRLS();

export const treatments = pgTable("treatments", {
  id: text("id").primaryKey(),
  categoryId: text("category_id")
    .notNull()
    .references(() => categories.id),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  durationMinutes: integer("duration_minutes").notNull(),
  price: text("price").notNull(),
  image: text("image"),
  imageAlt: text("image_alt").notNull().default(""),
  imageStoragePath: text("image_storage_path"),
  featured: boolean("featured").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
}).enableRLS();

export const employees = pgTable("employees", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .notNull()
    .defaultNow(),
}).enableRLS();

export const customers = pgTable(
  "customers",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    phone: text("phone").notNull(),
    notes: text("notes").notNull().default(""),
    marketingConsent: boolean("marketing_consent").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("customers_email_idx").on(table.email)]
).enableRLS();

export const bookings = pgTable(
  "bookings",
  {
    id: text("id").primaryKey(),
    treatmentId: text("treatment_id").notNull(),
    treatmentName: text("treatment_name").notNull(),
    priceLabel: text("price_label"),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.id),
    employeeName: text("employee_name").notNull(),
    customerId: text("customer_id")
      .notNull()
      .references(() => customers.id),
    date: text("date").notNull(),
    time: text("time").notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    status: bookingStatusEnum("status").notNull().default("confirmed"),
    notes: text("notes").notNull().default(""),
    bookingSource: text("booking_source").notNull().default("online"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("bookings_employee_date_idx").on(table.employeeId, table.date),
    index("bookings_customer_id_idx").on(table.customerId),
  ]
).enableRLS();

export const haircutReminders = pgTable("haircut_reminders", {
  bookingId: text("booking_id").primaryKey().references(() => bookings.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  consentText: text("consent_text").notNull(),
  consentAt: timestamp("consent_at", { withTimezone: true }).notNull().defaultNow(),
  token: uuid("token").notNull().unique().defaultRandom(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  firstAttemptAt: timestamp("first_attempt_at", { withTimezone: true }),
  sentAt: timestamp("sent_at", { withTimezone: true }),
}).enableRLS();

export const emailLogs = pgTable("email_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  bookingId: text("booking_id"),
  recipient: text("recipient").notNull(),
  type: emailTypeEnum("type").notNull(),
  status: emailStatusEnum("status").notNull().default("pending"),
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .notNull()
    .defaultNow(),
  sentAt: timestamp("sent_at", { withTimezone: true, mode: "string" }),
}).enableRLS();

export const adminUsers = pgTable("admin_users", {
  id: uuid("id").primaryKey().defaultRandom(),
  authUserId: uuid("auth_user_id").notNull().unique(),
  email: text("email").notNull(),
  fullName: text("full_name").notNull(),
  role: userRoleEnum("role").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .notNull()
    .defaultNow(),
}).enableRLS();

export const galleryImages = pgTable(
  "gallery_images",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    url: text("url").notNull(),
    storagePath: text("storage_path"),
    fileHash: text("file_hash"),
    mediaType: text("media_type").notNull().default("image"),
    altText: text("alt_text").notNull().default(""),
    caption: text("caption").notNull().default(""),
    sortOrder: integer("sort_order").notNull().default(0),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("gallery_images_file_hash_idx").on(table.fileHash),
    index("gallery_images_sort_order_idx").on(table.sortOrder),
  ]
).enableRLS();

// Customer loyalty is server-only; no public Data API policies are granted.
export const loyaltyMembers = pgTable('loyalty_members', {
  id: uuid('id').primaryKey().defaultRandom(),
  customerId: text('customer_id').references(() => customers.id),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  phone: text('phone').notNull().default(''),
  credentialVersion: integer('credential_version').notNull().default(1),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [check('loyalty_email_normalized',sql`${table.email} = lower(trim(${table.email}))`)]).enableRLS();

export const loyaltyVisits = pgTable('loyalty_visits', {
  id: uuid('id').primaryKey().defaultRandom(),
  memberId: uuid('member_id').notNull().references(() => loyaltyMembers.id),
  requestId: uuid('request_id').notNull().unique(),
  kind: text('kind').notNull(),
  paidConfirmed: boolean('paid_confirmed').notNull(),
  rewardTreatmentId: text('reward_treatment_id').references(() => treatments.id),
  happenedAt: timestamp('happened_at', { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  actorId: uuid('actor_id').notNull().references(() => adminUsers.id),
  voidedAt: timestamp('voided_at', { withTimezone: true }),
  voidedBy: uuid('voided_by').references(() => adminUsers.id),
  voidReason: text('void_reason'),
  receiptPayload: jsonb('receipt_payload'),
  receiptPreparedAt: timestamp('receipt_prepared_at', { withTimezone: true }),
  receiptSentAt: timestamp('receipt_sent_at', { withTimezone: true }),
}, table => [index('loyalty_visits_member_idx').on(table.memberId),check('loyalty_visit_kind',sql`${table.kind} IN ('paid','reward')`),check('loyalty_visit_payment',sql`(${table.kind}='paid' AND ${table.paidConfirmed}=true AND ${table.rewardTreatmentId} IS NULL) OR (${table.kind}='reward' AND ${table.paidConfirmed}=false AND ${table.rewardTreatmentId} IS NOT NULL)`)]).enableRLS();

export const loyaltyRequests = pgTable('loyalty_requests', {
  intentId: uuid('intent_id').notNull().defaultRandom(),
  id: uuid('id').primaryKey().defaultRandom(),
  memberId: uuid('member_id').notNull().references(() => loyaltyMembers.id),
  kind: text('kind').notNull(),
  status: text('status').notNull().default('pending'),
  submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  resolvedBy: uuid('resolved_by').references(() => adminUsers.id),
  visitId: uuid('visit_id').references(() => loyaltyVisits.id),
}, table => [index('loyalty_requests_member_idx').on(table.memberId,table.submittedAt),uniqueIndex('loyalty_request_intent_idx').on(table.memberId,table.intentId),uniqueIndex('loyalty_one_pending_request').on(table.memberId).where(sql`${table.status} = 'pending'`),check('loyalty_request_kind',sql`${table.kind} IN ('stamp','reward')`),check('loyalty_request_status',sql`${table.status} IN ('pending','approved','rejected','expired')`)]).enableRLS();

export const loyaltyVisitBookings = pgTable('loyalty_visit_bookings', {
  id: uuid('id').primaryKey().defaultRandom(),
  bookingId: text('booking_id').notNull().references(() => bookings.id),
  visitId: uuid('visit_id').notNull().references(() => loyaltyVisits.id),
  linkedAt: timestamp('linked_at', { withTimezone: true }).notNull().defaultNow(),
  releasedAt: timestamp('released_at', { withTimezone: true }),
}, table => [uniqueIndex('loyalty_active_booking').on(table.bookingId).where(sql`${table.releasedAt} IS NULL`)]).enableRLS();

export const loyaltyAccessTokens = pgTable('loyalty_access_tokens', {
  id: uuid('id').primaryKey().defaultRandom(),
  tokenHash: text('token_hash').notNull().unique(),
  email: text('email').notNull(),
  name: text('name').notNull(),
  phone: text('phone').notNull().default(''),
  ipHash: text('ip_hash').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
  // Card links in booking/stamp emails: usable repeatedly until they expire (30 days).
  reusable: boolean('reusable').notNull().default(false),
}, table => [index('loyalty_access_email_idx').on(table.email,table.createdAt), index('loyalty_access_ip_idx').on(table.ipHash,table.createdAt)]).enableRLS();
