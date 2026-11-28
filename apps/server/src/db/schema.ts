import { sql } from 'drizzle-orm';
import {
  type AnySQLiteColumn,
  check,
  index,
  uniqueIndex,
  integer,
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

/** Foto (e in futuro documenti) collegati a un componente. I file stanno in DATA_DIR/files. */
export const attachments = sqliteTable(
  'attachments',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    itemId: integer('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['image', 'document'] }).notNull(),
    /** Nome base dei file su disco (uuid): non cambia mai, quindi gli URL sono cacheabili per sempre. */
    fileKey: text('file_key').notNull().unique(),
    originalName: text('original_name'),
    mimeType: text('mime_type').notNull(),
    size: integer('size').notNull(),
    width: integer('width'),
    height: integer('height'),
    sortOrder: integer('sort_order').notNull().default(0),
    /** Solo documenti: titolo, tipo libero (datasheet, manuale…), indirizzo d'origine. */
    title: text('title'),
    docType: text('doc_type'),
    sourceUrl: text('source_url'),
    /** Solo documenti: esiste la miniatura <file_key>-thumb.webp (es. prima pagina del PDF). */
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

/** Un componente presso un fornitore: codice articolo del fornitore e link alla pagina prodotto. */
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

/** Distinta base: quanti pezzi di un componente servono per un esemplare del progetto. */
export const bomLines = sqliteTable(
  'bom_lines',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    projectId: integer('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    // RESTRICT: un componente usato in una distinta non si elimina per errore.
    itemId: integer('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'restrict' }),
    quantity: real('quantity').notNull(),
    /** Note libere, es. riferimenti sul circuito "R1, R2, R5". */
    note: text('note'),
  },
  (t) => [
    uniqueIndex('bom_lines_project_item_uq').on(t.projectId, t.itemId),
    index('bom_lines_item_idx').on(t.itemId),
  ],
);

/**
 * Movimenti di magazzino. La giacenza non è memorizzata: è la somma dei `delta` per ubicazione.
 * - in: carico (delta > 0) · out: scarico (delta < 0) · adjust: rettifica da inventario (delta ±)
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
    /** Solo per i carichi: da chi e a quanto (prezzo per unità del componente). */
    supplierId: integer('supplier_id').references(() => suppliers.id, { onDelete: 'set null' }),
    unitPrice: real('unit_price'),
    /** Prelievo per un progetto (es. "Preleva componenti" dalla distinta). */
    projectId: integer('project_id').references(() => projects.id, { onDelete: 'set null' }),
    /** Data effettiva del movimento (es. data d'acquisto), YYYY-MM-DD. created_at = inserimento. */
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
