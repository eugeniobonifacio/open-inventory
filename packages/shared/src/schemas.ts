import { z } from 'zod';

const name = z.string().trim().min(1).max(200);
const optionalText = z
  .string()
  .trim()
  .max(5000)
  .nullish()
  .transform((v) => (v ? v : null));
const id = z.number().int().positive();

/** Separatore per creare un percorso al volo: "Armadio / Cassetto 3". */
export const PATH_SEPARATOR = '/';

export const treeNodeInput = z.object({
  name: name.refine((v) => !v.includes(PATH_SEPARATOR), { message: 'name must not contain "/"' }),
  parentId: id.nullish().transform((v) => v ?? null),
  description: optionalText,
});
export type TreeNodeInput = z.input<typeof treeNodeInput>;

/** Crea (se mancano) tutti i livelli del percorso e restituisce la foglia. */
export const ensurePathInput = z.object({
  path: z.array(z.string().trim().min(1).max(200)).min(1).max(10),
});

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
});
export type ItemInput = z.input<typeof itemInput>;

/** Data di calendario YYYY-MM-DD (data effettiva del movimento, es. data d'acquisto). */
export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')
  .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid date');

/** Oggi in formato YYYY-MM-DD, nel fuso locale. */
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Motivo di un movimento: obbligatorio, ogni variazione di giacenza deve essere giustificata. */
const reason = z.string().trim().min(1).max(500);

/**
 * Creazione: si può indicare la quantità già presente, che diventa un carico sull'ubicazione
 * principale con il suo motivo (es. "Giacenza iniziale").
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
 * Nuovo movimento. `quantity` è sempre positiva:
 * in/out = quantità caricata/scaricata · adjust = quantità contata (la nuova giacenza in quell'ubicazione).
 * `locationId` omesso → ubicazione principale del componente. `note` è il motivo, obbligatorio.
 */
export const movementInput = z
  .object({
    type: z.enum(['in', 'out', 'adjust']),
    quantity: z.number().nonnegative().max(1e9),
    locationId: id.nullish(),
    note: reason,
    /** Data effettiva; omessa = oggi. */
    date: isoDate.optional(),
    /** Progetto per cui si preleva (facoltativo). */
    projectId: id.nullish().transform((v) => v ?? null),
    /** Solo carichi: fornitore e prezzo per unità (il fornitore viene collegato al componente). */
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
 * Modifica di un movimento esistente (solo in Gestione). Il tipo non cambia.
 * Carico/prelievo: quantità, ubicazione, motivo (+ fornitore e prezzo per i carichi).
 * Inventario: solo il motivo (la variazione dipendeva dalla giacenza di quel momento).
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
  lowStock: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});
export type SearchQuery = z.input<typeof searchQuery>;

export const IMAGE_LIMITS = {
  /** Dimensione massima per file accettata dal server (il client comprime prima). */
  maxBytes: 25 * 1024 * 1024,
  maxFilesPerUpload: 10,
  /** Lato lungo a cui il client ridimensiona prima dell'upload. */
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

/** Collegamento componente ↔ fornitore. */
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

/** Elenco generale dei movimenti, filtrabile. */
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
  /** Timeout per lo scaricamento da URL. */
  fetchTimeoutMs: 30_000,
} as const;

/** Tipi proposti; il campo è libero. */
export const DOCUMENT_TYPE_SUGGESTIONS = [
  'datasheet',
  'manuale',
  'schema',
  'application note',
  'modello 3D',
  'certificato',
  'firmware',
] as const;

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
  /** Pezzi per un esemplare del progetto. */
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

/** Preleva i componenti della distinta per `builds` esemplari. */
export const consumeInput = z.object({
  builds: z.number().int().positive().max(10000),
  date: isoDate.optional(),
  note: reason,
});
export type ConsumeInput = z.input<typeof consumeInput>;
