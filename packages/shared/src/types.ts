export interface Health {
  status: 'ok';
  version: string;
}

export type TreeKind = 'categories' | 'locations';

/** Nodo di categoria o ubicazione, con il percorso dalla radice (incluso se stesso). */
export interface TreeNode {
  id: number;
  name: string;
  parentId: number | null;
  description: string | null;
  path: string[];
  /** Componenti assegnati direttamente a questo nodo. */
  itemCount: number;
}

export interface NodeRef {
  id: number;
  path: string[];
}

export interface ImageUrls {
  /** ~320px, WebP: card e miniature */
  thumb: string;
  /** ~1280px, WebP: scheda e galleria */
  medium: string;
  /** max 2560px, JPEG senza metadati: zoom e download */
  full: string;
}

export interface ItemImage {
  id: number;
  width: number;
  height: number;
  urls: ImageUrls;
}

export interface ItemDocument {
  id: number;
  /** Titolo, o nome del file se non indicato. */
  title: string;
  docType: string | null;
  fileName: string | null;
  mimeType: string;
  size: number;
  /** Indirizzo da cui è stato scaricato, se importato da URL. */
  sourceUrl: string | null;
  /** Apertura/scaricamento (PDF e immagini si aprono nel browser, il resto si scarica). */
  url: string;
  /** Miniatura (es. prima pagina del PDF), se disponibile. */
  thumbUrl: string | null;
  createdAt: string;
}

export interface ItemSummary {
  id: number;
  name: string;
  sku: string | null;
  unit: string;
  parameters: Record<string, string>;
  category: NodeRef | null;
  location: NodeRef | null;
  /** Miniatura della prima foto (copertina). */
  coverUrl: string | null;
  /** Giacenza totale (somma su tutte le ubicazioni). */
  stock: number;
  /** minStock > 0 e giacenza sotto la soglia. */
  lowStock: boolean;
}

export type MovementType = 'in' | 'out' | 'adjust';

export interface StockLine {
  /** null = giacenza senza ubicazione. */
  location: NodeRef | null;
  quantity: number;
}

export interface SupplierRef {
  id: number;
  name: string;
}

export interface Movement {
  id: number;
  type: MovementType;
  /** Variazione con segno: + carico, − scarico. */
  delta: number;
  location: NodeRef | null;
  note: string | null;
  /** Progetto per cui è stato fatto il prelievo. */
  project: { id: number; name: string } | null;
  /** Solo carichi. */
  supplier: SupplierRef | null;
  unitPrice: number | null;
  /** Data effettiva del movimento, YYYY-MM-DD. */
  date: string;
  /** Data e ora di inserimento (UTC). */
  createdAt: string;
}

/** Movimento nell'elenco generale: con il componente a cui si riferisce. */
export interface MovementWithItem extends Movement {
  item: { id: number; name: string; unit: string };
}

export interface MovementWithItemList {
  movements: MovementWithItem[];
  total: number;
}

export interface Supplier {
  id: number;
  name: string;
  website: string | null;
  notes: string | null;
  /** Componenti collegati. */
  itemCount: number;
}

export interface PricePoint {
  unitPrice: number;
  /** Data del carico, YYYY-MM-DD. */
  date: string;
}

/** Il componente presso un fornitore. */
export interface ItemSupplier {
  id: number;
  supplier: SupplierRef & { website: string | null };
  supplierSku: string | null;
  url: string | null;
  /** Ultimo carico con prezzo da questo fornitore. */
  lastPrice: PricePoint | null;
}

export interface AppConfig {
  /** Codice ISO 4217 per i prezzi (es. EUR). */
  currency: string;
}

export interface MovementList {
  movements: Movement[];
  total: number;
}

export interface Item extends ItemSummary {
  /** In ordine: la prima è la copertina. */
  images: ItemImage[];
  documents: ItemDocument[];
  /** Giacenza per ubicazione (solo righe ≠ 0), la principale per prima. */
  stockByLocation: StockLine[];
  suppliers: ItemSupplier[];
  /** Ultimo prezzo pagato, da qualunque fornitore. */
  lastPrice: (PricePoint & { supplier: SupplierRef | null }) | null;
  description: string | null;
  notes: string | null;
  minStock: number;
  createdAt: string;
  updatedAt: string;
}

export interface SearchResult {
  items: ItemSummary[];
  total: number;
}

export interface ApiErrorBody {
  error: string;
  message: string;
  issues?: unknown;
}

export type ProjectStatus = 'planned' | 'active' | 'done';

export interface ProjectSummary {
  id: number;
  name: string;
  description: string | null;
  status: ProjectStatus;
  lineCount: number;
  /** Esemplari costruibili con le giacenze attuali (null se la distinta è vuota). */
  buildable: number | null;
  updatedAt: string;
}

export interface BomLine {
  id: number;
  item: {
    id: number;
    name: string;
    sku: string | null;
    unit: string;
    coverUrl: string | null;
    stock: number;
  };
  /** Pezzi per esemplare. */
  quantity: number;
  note: string | null;
  /** Ultimo prezzo unitario pagato, se noto. */
  unitPrice: number | null;
  /** Esemplari costruibili considerando solo questa riga. */
  buildable: number;
}

export interface Project extends ProjectSummary {
  lines: BomLine[];
  /** Costo stimato per esemplare dagli ultimi prezzi; `missingPrices` = righe senza prezzo. */
  cost: { perBuild: number; missingPrices: number };
}

/** Anteprima di "Preleva componenti": da dove si preleva, riga per riga. */
export interface ConsumePlan {
  builds: number;
  lines: {
    lineId: number;
    item: { id: number; name: string; unit: string };
    needed: number;
    takes: { location: NodeRef | null; quantity: number }[];
    /** Quanto manca (0 se coperto). */
    missing: number;
  }[];
  feasible: boolean;
}
