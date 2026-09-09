/**
 * Schema — the single source of truth for the Fulala data model.
 *
 * Merges the domain depth of Stack A (members, achievements, transactions,
 * full modifier taxonomy) with the display/canvas pipeline of Stack B
 * (screen registry, display channels, canvas docs, publish versions).
 *
 * Every table carries a storeId for multitenancy; every row is immutable-
 * friendly (created/updated timestamps, no in-place deletes for auditables).
 */
import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

// ── Tenancy ──────────────────────────────────────────────────────────────

export const stores = sqliteTable("stores", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  address: text("address"),
  phone: text("phone"),
  timezone: text("timezone").notNull().default("Europe/Prague"),
  currency: text("currency").notNull().default("CZK"),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  settings: text("settings", { mode: "json" }).notNull().default("{}"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

// ── Settings (key-value, scoped per store) ───────────────────────────────

export const settings = sqliteTable("settings", {
  storeId: text("store_id").references(() => stores.id),
  key: text("key").notNull(),
  value: text("value", { mode: "json" }).notNull(),
  updatedAt: integer("updated_at").notNull(),
}, (t) => [
  uniqueIndex("idx_settings_store_key").on(t.storeId, t.key),
]);

// ── Menu ─────────────────────────────────────────────────────────────────

export const categories = sqliteTable("categories", {
  id: text("id").primaryKey(),
  storeId: text("store_id").notNull().references(() => stores.id),
  name: text("name").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at").notNull(),
}, (t) => [index("idx_cat_store").on(t.storeId)]);

export const menuItems = sqliteTable("menu_items", {
  id: text("id").primaryKey(),
  storeId: text("store_id").notNull().references(() => stores.id),
  categoryId: text("category_id").references(() => categories.id),
  name: text("name").notNull(),
  description: text("description"),
  price: real("price").notNull(),
  imageUrl: text("image_url"),
  dietaryTags: text("dietary_tags", { mode: "json" }).notNull().default("[]"),
  modifiers: text("modifiers", { mode: "json" }).notNull().default("[]"),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
}, (t) => [index("idx_item_store").on(t.storeId), index("idx_item_cat").on(t.categoryId)]);

// ── Dining tables + QR ───────────────────────────────────────────────────

export const diningTables = sqliteTable("dining_tables", {
  id: text("id").primaryKey(),
  storeId: text("store_id").notNull().references(() => stores.id),
  label: text("label").notNull(),
  seats: integer("seats").notNull().default(2),
  status: text("status").notNull().default("free"), // free | occupied | reserved
  activeQrCodeId: text("active_qr_code_id"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
}, (t) => [index("idx_table_store").on(t.storeId)]);

export const qrCodes = sqliteTable("qr_codes", {
  id: text("id").primaryKey(),
  storeId: text("store_id").notNull().references(() => stores.id),
  tableId: text("table_id").references(() => diningTables.id),
  token: text("token").notNull().unique(),
  url: text("url").notNull(),
  label: text("label"),
  version: integer("version").notNull().default(1),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  scansCount: integer("scans_count").notNull().default(0),
  rotatedAt: integer("rotated_at"),
  createdAt: integer("created_at").notNull(),
}, (t) => [index("idx_qr_table").on(t.tableId), index("idx_qr_active").on(t.isActive)]);

// ── Table sessions (scan → open → order) ────────────────────────────────

export const tableSessions = sqliteTable("table_sessions", {
  id: text("id").primaryKey(),
  storeId: text("store_id").notNull().references(() => stores.id),
  tableId: text("table_id").notNull().references(() => diningTables.id),
  qrCodeId: text("qr_code_id").references(() => qrCodes.id),
  status: text("status").notNull().default("open"), // open | closed
  openedAt: integer("opened_at").notNull(),
  closedAt: integer("closed_at"),
}, (t) => [index("idx_session_table").on(t.tableId), index("idx_session_status").on(t.status)]);

// ── Orders ───────────────────────────────────────────────────────────────

export const orders = sqliteTable("orders", {
  id: text("id").primaryKey(),
  storeId: text("store_id").notNull().references(() => stores.id),
  tableId: text("table_id").references(() => diningTables.id),
  sessionId: text("session_id").references(() => tableSessions.id),
  status: text("status").notNull().default("pending"), // pending | confirmed | preparing | ready | served | cancelled
  paymentStatus: text("payment_status").notNull().default("unpaid"), // unpaid | processing | paid | refunded
  subtotal: real("subtotal").notNull().default(0),
  tax: real("tax").notNull().default(0),
  total: real("total").notNull().default(0),
  items: text("items", { mode: "json" }).notNull().default("[]"),
  customerName: text("customer_name"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
}, (t) => [index("idx_order_store").on(t.storeId), index("idx_order_status").on(t.status)]);

// ── Payments ─────────────────────────────────────────────────────────────

export const payments = sqliteTable("payments", {
  id: text("id").primaryKey(),
  storeId: text("store_id").notNull().references(() => stores.id),
  orderId: text("order_id").notNull().references(() => orders.id),
  stripePaymentIntentId: text("stripe_payment_intent_id"),
  stripeRefundId: text("stripe_refund_id"),
  amount: integer("amount").notNull(), // minor units (haléř/cent)
  currency: text("currency").notNull().default("czk"),
  status: text("status").notNull().default("pending"), // pending | succeeded | failed | refunded
  idempotencyKey: text("idempotency_key").notNull().unique(),
  createdAt: integer("created_at").notNull(),
}, (t) => [index("idx_pay_order").on(t.orderId)]);

// ── Members / loyalty ────────────────────────────────────────────────────

export const members = sqliteTable("members", {
  id: text("id").primaryKey(),
  storeId: text("store_id").references(() => stores.id),
  cardUid: text("card_uid").notNull().unique(),
  name: text("name"),
  email: text("email"),
  phone: text("phone"),
  avatarEmoji: text("avatar_emoji").notNull().default("🥟"),
  points: integer("points").notNull().default(0),
  lifetimePoints: integer("lifetime_points").notNull().default(0),
  tier: text("tier").notNull().default("dough"),
  visits: integer("visits").notNull().default(0),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
}, (t) => [index("idx_member_card").on(t.cardUid)]);

// ── Screen registry + display channels (the "tentacle" model) ────────────

/** Authoritative list of screens (tv-noodles, tv-dumplings, …). */
export const screenRegistry = sqliteTable("screen_registry", {
  slug: text("slug").primaryKey(),
  storeId: text("store_id").notNull().references(() => stores.id),
  title: text("title").notNull(),
  subtitle: text("subtitle"),
  defaultCategory: text("default_category"),
  isTvScreen: integer("is_tv_screen", { mode: "boolean" }).notNull().default(true),
  archived: integer("archived", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at").notNull(),
});

/** Which prepared canvas design is LIVE on each screen. */
export const displayChannels = sqliteTable("display_channels", {
  screenSlug: text("screen_slug").notNull().references(() => screenRegistry.slug),
  storeId: text("store_id").notNull().references(() => stores.id),
  liveDocId: text("live_doc_id"),
  designIds: text("design_ids", { mode: "json" }).notNull().default("[]"),
  updatedAt: integer("updated_at").notNull(),
}, (t) => [uniqueIndex("idx_channel_screen").on(t.screenSlug)]);

/** Canvas design docs — published (live) and draft. */
export const canvasDocs = sqliteTable("canvas_docs", {
  docId: text("doc_id").primaryKey(),
  storeId: text("store_id").notNull().references(() => stores.id),
  slug: text("slug").notNull(),
  kind: text("kind").notNull().default("canvas"), // canvas | sections
  doc: text("doc", { mode: "json" }).notNull(),
  publishedAt: integer("published_at"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
}, (t) => [index("idx_canvas_store").on(t.storeId)]);

// ── Re-exports for convenience ───────────────────────────────────────────

export { sql };
