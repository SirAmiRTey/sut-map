import {
  pgTable,
  serial,
  text,
  integer,
  doublePrecision,
  boolean,
  timestamp,
  uniqueIndex,
  check,
  index,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const categories = pgTable(
  'categories',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    nameFa: text('name_fa').notNull(),
    defaultIconKey: text('default_icon_key').notNull().default('mission_letter'),
    defaultColor: text('default_color').notNull().default('#FFD166'),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('categories_color_hex_chk', sql`${table.defaultColor} ~ '^#[0-9A-Fa-f]{6}$'`),
  ],
);

export const admins = pgTable(
  'admins',
  {
    id: serial('id').primaryKey(),
    username: text('username').notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    role: text('role').notNull().default('editor'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  },
  (table) => [
    check('admins_role_chk', sql`${table.role} IN ('superadmin', 'editor')`),
  ],
);

export const adminSessions = pgTable(
  'admin_sessions',
  {
    id: text('id').primaryKey(),
    adminId: integer('admin_id')
      .notNull()
      .references(() => admins.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('admin_sessions_admin_idx').on(table.adminId)],
);

export const locations = pgTable(
  'locations',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    officialName: text('official_name').notNull(),
    normalizedOfficialName: text('normalized_official_name').notNull(),
    compactOfficialName: text('compact_official_name').notNull(),
    pdfCode: text('pdf_code'),
    gridRef: text('grid_ref'),
    categoryId: integer('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'restrict' }),
    xNorm: doublePrecision('x_norm').notNull(),
    yNorm: doublePrecision('y_norm').notNull(),
    iconKey: text('icon_key').notNull().default('mission_letter'),
    blipColor: text('blip_color').notNull().default('#FFD166'),
    minZoomTier: integer('min_zoom_tier').notNull().default(1),
    priority: integer('priority').notNull().default(50),
    description: text('description'),
    isPublished: boolean('is_published').notNull().default(true),
    updatedByAdminId: integer('updated_by_admin_id').references(() => admins.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('locations_x_norm_chk', sql`${table.xNorm} >= 0 AND ${table.xNorm} <= 1`),
    check('locations_y_norm_chk', sql`${table.yNorm} >= 0 AND ${table.yNorm} <= 1`),
    check('locations_zoom_tier_chk', sql`${table.minZoomTier} IN (1, 2, 3)`),
    check('locations_priority_chk', sql`${table.priority} >= 0 AND ${table.priority} <= 100`),
    check('locations_color_hex_chk', sql`${table.blipColor} ~ '^#[0-9A-Fa-f]{6}$'`),
    index('locations_category_idx').on(table.categoryId),
    index('locations_published_idx').on(table.isPublished),
  ],
);

export const locationAliases = pgTable(
  'location_aliases',
  {
    id: serial('id').primaryKey(),
    locationId: integer('location_id')
      .notNull()
      .references(() => locations.id, { onDelete: 'cascade' }),
    alias: text('alias').notNull(),
    normalizedAlias: text('normalized_alias').notNull(),
    compactAlias: text('compact_alias').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('location_aliases_loc_norm_uniq').on(table.locationId, table.normalizedAlias),
    index('location_aliases_loc_idx').on(table.locationId),
  ],
);

export const locationPhotos = pgTable(
  'location_photos',
  {
    id: serial('id').primaryKey(),
    locationId: integer('location_id')
      .notNull()
      .references(() => locations.id, { onDelete: 'cascade' }),
    filePath: text('file_path').notNull(),
    thumbPath: text('thumb_path').notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    blurDataUrl: text('blur_data_url').notNull(),
    caption: text('caption'),
    sortOrder: integer('sort_order').notNull().default(0),
    isCover: boolean('is_cover').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('location_photos_loc_idx').on(table.locationId),
    uniqueIndex('location_photos_single_cover_idx')
      .on(table.locationId)
      .where(sql`${table.isCover} = TRUE`),
  ],
);
