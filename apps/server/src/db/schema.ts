import { sql } from 'drizzle-orm';
import {
  type AnySQLiteColumn,
  check,
  index,
  uniqueIndex,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';

const timestamps = {
  createdAt: text('created_at')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text('updated_at')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
};

export const categories = sqliteTable(
  'categories',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name').notNull(),
    description: text('description'),
    parentId: integer('parent_id').references((): AnySQLiteColumn => categories.id, {
      onDelete: 'restrict',
    }),
    ...timestamps,
  },
  (t) => [index('categories_parent_idx').on(t.parentId)],
);

export const locations = sqliteTable(
  'locations',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name').notNull(),
    description: text('description'),
    parentId: integer('parent_id').references((): AnySQLiteColumn => locations.id, {
      onDelete: 'restrict',
    }),
    ...timestamps,
  },
  (t) => [index('locations_parent_idx').on(t.parentId)],
);

export const items = sqliteTable(
  'items',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name').notNull(),
    sku: text('sku').unique(),
    description: text('description'),
    notes: text('notes'),
    categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
    locationId: integer('location_id').references(() => locations.id, { onDelete: 'set null' }),
    unit: text('unit').notNull().default('pz'),
    minStock: real('min_stock').notNull().default(0),
    parameters: text('parameters', { mode: 'json' })
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
    ...timestamps,
  },
  (t) => [
    index('items_category_idx').on(t.categoryId),
    index('items_location_idx').on(t.locationId),
  ],
);

/** Free tags: cross-cutting labels, independent from the category tree. Names are case-insensitive. */
export const tags = sqliteTable('tags', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  createdAt: text('created_at')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export const itemTags = sqliteTable(
  'item_tags',
  {
    itemId: integer('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    tagId: integer('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.itemId, t.tagId] }), index('item_tags_tag_idx').on(t.tagId)],
);

/** Photos (and documents) attached to a part. The files live in DATA_DIR/files. */
export const attachments = sqliteTable(
  'attachments',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    itemId: integer('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['image', 'document'] }).notNull(),
    /** Base name of the files on disk (uuid): never changes, so the URLs are cacheable forever. */
    fileKey: text('file_key').notNull().unique(),
    originalName: text('original_name'),
    mimeType: text('mime_type').notNull(),
    size: integer('size').notNull(),
    width: integer('width'),
    height: integer('height'),
    sortOrder: integer('sort_order').notNull().default(0),
    /** Documents only: title, free-form type (datasheet, manual…), source URL. */
    title: text('title'),
    docType: text('doc_type'),
    sourceUrl: text('source_url'),
    /** Documents only: the thumbnail <file_key>-thumb.webp exists (e.g. first page of the PDF). */
    hasThumb: integer('has_thumb', { mode: 'boolean' }).notNull().default(false),
    createdAt: text('created_at')
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => [index('attachments_item_idx').on(t.itemId, t.kind, t.sortOrder)],
);

export const suppliers = sqliteTable('suppliers', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  website: text('website'),
  notes: text('notes'),
  ...timestamps,
});

/** A part at a supplier: the supplier's part number and link to the product page. */
export const itemSuppliers = sqliteTable(
  'item_suppliers',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    itemId: integer('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    supplierId: integer('supplier_id')
      .notNull()
      .references(() => suppliers.id, { onDelete: 'restrict' }),
    supplierSku: text('supplier_sku'),
    url: text('url'),
    createdAt: text('created_at')
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => [
    uniqueIndex('item_suppliers_item_supplier_uq').on(t.itemId, t.supplierId),
    index('item_suppliers_supplier_idx').on(t.supplierId),
  ],
);

export const projects = sqliteTable(
  'projects',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name').notNull(),
    description: text('description'),
    status: text('status', { enum: ['planned', 'active', 'done'] })
      .notNull()
      .default('planned'),
    ...timestamps,
  },
  (t) => [check('projects_status_ck', sql`${t.status} IN ('planned', 'active', 'done')`)],
);

/** BOM: how many pieces of a part are needed for one unit of the project. */
export const bomLines = sqliteTable(
  'bom_lines',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    projectId: integer('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    // RESTRICT: a part used in a BOM can't be deleted by mistake.
    itemId: integer('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'restrict' }),
    quantity: real('quantity').notNull(),
    /** Free-form notes, e.g. circuit references "R1, R2, R5". */
    note: text('note'),
  },
  (t) => [
    uniqueIndex('bom_lines_project_item_uq').on(t.projectId, t.itemId),
    index('bom_lines_item_idx').on(t.itemId),
  ],
);

/**
 * Stock movements. Stock is not stored: it is the sum of the `delta`s per location.
 * - in: stock-in (delta > 0) · out: stock-out (delta < 0) · adjust: count adjustment (delta ±)
 */
export const movements = sqliteTable(
  'movements',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    itemId: integer('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    locationId: integer('location_id').references(() => locations.id, { onDelete: 'set null' }),
    type: text('type', { enum: ['in', 'out', 'adjust'] }).notNull(),
    delta: real('delta').notNull(),
    note: text('note'),
    /** Stock-ins only: from whom and at what price (price per unit of the part). */
    supplierId: integer('supplier_id').references(() => suppliers.id, { onDelete: 'set null' }),
    unitPrice: real('unit_price'),
    /** Take for a project (e.g. "Take parts" from the BOM). */
    projectId: integer('project_id').references(() => projects.id, { onDelete: 'set null' }),
    /** Actual date of the movement (e.g. purchase date), YYYY-MM-DD. created_at = insertion time. */
    date: text('date').notNull(),
    createdAt: text('created_at')
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => [
    index('movements_item_idx').on(t.itemId, t.locationId),
    index('movements_location_idx').on(t.locationId),
    index('movements_item_date_idx').on(t.itemId, t.date),
    check('movements_type_ck', sql`${t.type} IN ('in', 'out', 'adjust')`),
  ],
);
