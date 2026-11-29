import { z } from 'zod';

const name = z.string().trim().min(1).max(200);
const optionalText = z
  .string()
  .trim()
  .max(5000)
  .nullish()
  .transform((v) => (v ? v : null));
const id = z.number().int().positive();

/** Separator for creating a path on the fly: "Armadio / Cassetto 3". */
export const PATH_SEPARATOR = '/';

export const treeNodeInput = z.object({
  name: name.refine((v) => !v.includes(PATH_SEPARATOR), { message: 'name must not contain "/"' }),
  parentId: id.nullish().transform((v) => v ?? null),
  description: optionalText,
});
export type TreeNodeInput = z.input<typeof treeNodeInput>;

/** Creates all levels of the path (if missing) and returns the leaf. */
export const ensurePathInput = z.object({
  path: z.array(z.string().trim().min(1).max(200)).min(1).max(10),
});

/** Tag name: short, no commas (commas separate tags in the input field). */
export const tagName = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .refine((v) => !v.includes(','), { message: 'Tag names cannot contain commas' });

export const tagInput = z.object({ name: tagName });

export const itemInput = z.object({
  name,
  sku: z
    .string()
    .trim()
    .max(100)
    .nullish()
    .transform((v) => (v ? v : null)),
  description: optionalText,
  notes: optionalText,
  categoryId: id.nullish().transform((v) => v ?? null),
  locationId: id.nullish().transform((v) => v ?? null),
  unit: z.string().trim().min(1).max(30).default('pz'),
  minStock: z.number().nonnegative().default(0),
  parameters: z.record(z.string().trim().min(1).max(60), z.string().trim().max(200)).default({}),
  /** Tag names; unknown ones are created (case-insensitive match with existing tags). */
  tags: z.array(tagName).max(30).default([]),
});
export type ItemInput = z.input<typeof itemInput>;

/** Calendar date YYYY-MM-DD (actual date of the movement, e.g. purchase date). */
export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')
  .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid date');

/** Today in YYYY-MM-DD format, in the local time zone. */
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Movement reason: required, every stock change must be justified. */
const reason = z.string().trim().min(1).max(500);

/**
 * Creation: the quantity already on hand can be given; it becomes a stock-in on the main
 * location with its reason (e.g. "Initial stock").
 */
export const itemCreateInput = itemInput
  .extend({
    initialQuantity: z.number().nonnegative().max(1e9).optional(),
    initialReason: reason.optional(),
  })
  .refine((v) => !v.initialQuantity || v.initialReason, {
    message: 'initialReason is required with initialQuantity',
    path: ['initialReason'],
  });
export type ItemCreateInput = z.input<typeof itemCreateInput>;

/**
 * New movement. `quantity` is always positive:
 * in/out = quantity stocked in/out · adjust = counted quantity (the new stock at that location).
 * `locationId` omitted → the part's main location. `note` is the reason, required.
 */
export const movementInput = z
  .object({
    type: z.enum(['in', 'out', 'adjust']),
    quantity: z.number().nonnegative().max(1e9),
    locationId: id.nullish(),
    note: reason,
    /** Actual date; omitted = today. */
    date: isoDate.optional(),
    /** Project the take is for (optional). */
    projectId: id.nullish().transform((v) => v ?? null),
    /** Stock-ins only: supplier and price per unit (the supplier gets linked to the part). */
    supplierId: id.nullish().transform((v) => v ?? null),
    unitPrice: z
      .number()
      .nonnegative()
      .max(1e9)
      .nullish()
      .transform((v) => v ?? null),
  })
  .refine((m) => m.type === 'in' || (m.supplierId === null && m.unitPrice === null), {
    message: 'supplier and price are only allowed on stock-in movements',
    path: ['supplierId'],
  });
export type MovementInput = z.input<typeof movementInput>;

/**
 * Edit of an existing movement (Manage mode only). The type doesn't change.
 * Stock-in/take: quantity, location, reason (+ supplier and price for stock-ins).
 * Count: only the reason (the change depended on the stock at that moment).
 */
export const movementUpdateInput = z.object({
  quantity: z.number().positive().max(1e9).optional(),
  locationId: id.nullish(),
  note: reason,
  date: isoDate.optional(),
  supplierId: id.nullish().transform((v) => v ?? null),
  unitPrice: z
    .number()
    .nonnegative()
    .max(1e9)
    .nullish()
    .transform((v) => v ?? null),
});
export type MovementUpdateInput = z.input<typeof movementUpdateInput>;

export const searchQuery = z.object({
  q: z.string().trim().max(200).default(''),
  categoryId: z.coerce.number().int().positive().optional(),
  locationId: z.coerce.number().int().positive().optional(),
  /** Comma-separated tag ids: parts must have all of them. */
  tagIds: z
    .string()
    .optional()
    .transform((v) =>
      v
        ? v
            .split(',')
            .map(Number)
            .filter((n) => Number.isInteger(n) && n > 0)
        : [],
    ),
  lowStock: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});
export type SearchQuery = z.input<typeof searchQuery>;

export const IMAGE_LIMITS = {
  /** Maximum file size accepted by the server (the client compresses first). */
  maxBytes: 25 * 1024 * 1024,
  maxFilesPerUpload: 10,
  /** Long side the client resizes to before upload. */
  clientMaxSide: 2560,
} as const;

export const reorderInput = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(500),
});

const url = z
  .string()
  .trim()
  .max(1000)
  .nullish()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^https?:\/\//i.test(v), {
    message: 'URL must start with http(s)://',
  });

export const supplierInput = z.object({
  name,
  website: url,
  notes: optionalText,
});
export type SupplierInput = z.input<typeof supplierInput>;

/** Part ↔ supplier link. */
export const itemSupplierInput = z.object({
  supplierId: id,
  supplierSku: z
    .string()
    .trim()
    .max(100)
    .nullish()
    .transform((v) => (v ? v : null)),
  url,
});
export type ItemSupplierInput = z.input<typeof itemSupplierInput>;

/** General list of movements, filterable. */
export const movementsQuery = z.object({
  itemId: z.coerce.number().int().positive().optional(),
  type: z.enum(['in', 'out', 'adjust']).optional(),
  locationId: z.coerce.number().int().positive().optional(),
  supplierId: z.coerce.number().int().positive().optional(),
  projectId: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});
export type MovementsQuery = z.input<typeof movementsQuery>;

export const DOCUMENT_LIMITS = {
  maxBytes: 50 * 1024 * 1024,
  /** Timeout for downloading from a URL. */
  fetchTimeoutMs: 30_000,
} as const;

const docMeta = {
  title: z
    .string()
    .trim()
    .max(200)
    .nullish()
    .transform((v) => (v ? v : null)),
  docType: z
    .string()
    .trim()
    .max(60)
    .nullish()
    .transform((v) => (v ? v : null)),
};

export const documentUpdateInput = z.object(docMeta);
export type DocumentUpdateInput = z.input<typeof documentUpdateInput>;

export const documentFromUrlInput = z.object({
  ...docMeta,
  url: z
    .string()
    .trim()
    .max(2000)
    .refine((v) => /^https?:\/\//i.test(v), { message: 'URL must start with http(s)://' }),
});
export type DocumentFromUrlInput = z.input<typeof documentFromUrlInput>;

export const PROJECT_STATUSES = ['planned', 'active', 'done'] as const;

export const projectInput = z.object({
  name,
  description: optionalText,
  status: z.enum(PROJECT_STATUSES).default('planned'),
});
export type ProjectInput = z.input<typeof projectInput>;

export const bomLineInput = z.object({
  itemId: id,
  /** Pieces per unit of the project. */
  quantity: z.number().positive().max(1e6),
  note: z
    .string()
    .trim()
    .max(500)
    .nullish()
    .transform((v) => (v ? v : null)),
});
export type BomLineInput = z.input<typeof bomLineInput>;

export const bomLineUpdateInput = bomLineInput.omit({ itemId: true });
export type BomLineUpdateInput = z.input<typeof bomLineUpdateInput>;

/** Takes the BOM parts for `builds` units. */
export const consumeInput = z.object({
  builds: z.number().int().positive().max(10000),
  date: isoDate.optional(),
  note: reason,
});
export type ConsumeInput = z.input<typeof consumeInput>;
