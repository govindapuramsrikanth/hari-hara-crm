import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const leads = sqliteTable("leads", {
  id: text().primaryKey(),
  owner: text().notNull(),
  name: text().notNull(),
  phone: text().notNull(),
  source: text().notNull(),
  campaign: text(),
  contentUrl: text("content_url"),
  location: text().notNull(),
  language: text().notNull(),
  interest: text().notNull(),
  notes: text().notNull(),
  stage: text().notNull(),
  lostReason: text("lost_reason"),
  quoteSentAt: text("quote_sent_at"),
  due: text(),
  dueTime: text("due_time"),
  nextAction: text("next_action"),
  firstReply: text("first_reply"),
  created: text().notNull(),
  updated: text().notNull(),
  revision: text().notNull(),
}, (table) => [uniqueIndex("leads_owner_phone").on(table.owner, table.phone)]);

export const quotes = sqliteTable("quotes", {
  id: text().primaryKey(),
  owner: text().notNull(),
  leadId: text("lead_id").notNull().references(() => leads.id),
  customer: text().notNull(),
  phone: text().notNull(),
  location: text().notNull(),
  machine: text().notNull(),
  quantity: integer().notNull(),
  unitPrice: integer("unit_price").notNull(),
  catalogPrices: text("catalog_prices"),
  snapshot: text(),
  terms: text().notNull(),
  created: text().notNull(),
}, (table) => [index("quotes_owner_lead").on(table.owner, table.leadId)]);

export const activity = sqliteTable("activity", {
  id: text().primaryKey(),
  owner: text().notNull(),
  leadId: text("lead_id").notNull().references(() => leads.id),
  kind: text().notNull(),
  note: text().notNull(),
  due: text(),
  created: text().notNull(),
}, (table) => [index("activity_owner_lead").on(table.owner, table.leadId)]);

export const scheduledFollowups = sqliteTable("scheduled_followups", {
  id: text().primaryKey(),
  owner: text().notNull(),
  leadId: text("lead_id").notNull().references(() => leads.id),
  quoteId: text("quote_id").notNull().references(() => quotes.id),
  scheduledAt: text("scheduled_at").notNull(),
  message: text().notNull(),
  status: text().notNull(),
  approvedAt: text("approved_at"),
  approvedPhone: text("approved_phone"),
  revision: text().notNull(),
}, (table) => [index("scheduled_followups_queue").on(table.owner, table.status, table.scheduledAt)]);

export const marketProfiles = sqliteTable("market_profiles", {
  owner: text().notNull(),
  id: text().notNull(),
  details: text().notNull(),
}, (table) => [primaryKey({ columns: [table.owner, table.id] })]);

export const marketWeeks = sqliteTable("market_weeks", {
  owner: text().notNull(),
  profileId: text("profile_id").notNull(),
  week: text().notNull(),
  publicValues: text("public_values"),
  insightValues: text("insight_values"),
}, (table) => [primaryKey({ columns: [table.owner, table.profileId, table.week] })]);

export const quoteSettings = sqliteTable("quote_settings", {
  owner: text().primaryKey(),
  revision: text().notNull(),
  settings: text().notNull(),
});

export const accounts = sqliteTable("accounts", {
  id:text().primaryKey(),
  workspace:text().notNull(),
  email:text().notNull().unique(),
  role:text().notNull(),
  salt:text().notNull(),
  digest:text().notNull(),
  active:integer().notNull().default(1),
  failures:integer().notNull().default(0),
  recoveryStatus:text("recovery_status"),
  recoveryAttempts:integer("recovery_attempts").notNull().default(0),
  recoveryHash:text("recovery_hash"),
  recoverySent:integer("recovery_sent"),
  recoveryWindow:integer("recovery_window"),
  recoveryCount:integer("recovery_count").notNull().default(0),
  paidThrough:text("paid_through"),
  blockedUntil:integer("blocked_until").notNull().default(0),
});

export const sessions = sqliteTable("sessions", {
  tokenHash:text("token_hash").primaryKey(),
  accountId:text("account_id").notNull().references(()=>accounts.id),
  expires:integer().notNull(),
});

export const businessInvites = sqliteTable("business_invites", {
  email: text("email").primaryKey(),
  digest: text("digest").notNull(),
  expires: integer("expires").notNull(),
});

export const receipts = sqliteTable("subscription_receipts", {
  id:text().primaryKey(),
  buyer:text().notNull().references(()=>accounts.id),
  paise:integer().notNull(),
  paid:text().notNull(),
  method:text().notNull(),
  created:integer().notNull(),
  voided:integer(),
});
