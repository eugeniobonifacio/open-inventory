export interface Health {
  status: 'ok';
  version: string;
}

export type TreeKind = 'categories' | 'locations';

/** Category or location node, with the path from the root (including itself). */
export interface TreeNode {
  id: number;
  name: string;
  parentId: number | null;
  description: string | null;
  path: string[];
  /** Parts assigned directly to this node. */
  itemCount: number;
}

export interface NodeRef {
  id: number;
  path: string[];
}

export interface ImageUrls {
  /** ~320px, WebP: cards and thumbnails */
  thumb: string;
  /** ~1280px, WebP: part page and gallery */
  medium: string;
  /** max 2560px, JPEG without metadata: zoom and download */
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
  /** Title, or the file name if not given. */
  title: string;
  docType: string | null;
  fileName: string | null;
  mimeType: string;
  size: number;
  /** URL it was downloaded from, if imported from a URL. */
  sourceUrl: string | null;
  /** Open/download (PDFs and images open in the browser, the rest downloads). */
  url: string;
  /** Thumbnail (e.g. first page of the PDF), if available. */
  thumbUrl: string | null;
  createdAt: string;
}

export interface TagRef {
  id: number;
  name: string;
}

export interface Tag extends TagRef {
  /** Parts with this tag. */
  itemCount: number;
}

export interface ItemSummary {
  id: number;
  name: string;
  sku: string | null;
  unit: string;
  parameters: Record<string, string>;
  category: NodeRef | null;
  location: NodeRef | null;
  /** Thumbnail of the first photo (cover). */
  coverUrl: string | null;
  /** Total stock (sum over all locations). */
  stock: number;
  /** minStock > 0 and stock below the threshold. */
  lowStock: boolean;
  /** Sorted by name. */
  tags: TagRef[];
}

export type MovementType = 'in' | 'out' | 'adjust';

export interface StockLine {
  /** null = stock without a location. */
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
  /** Signed change: + stock-in, − stock-out. */
  delta: number;
  location: NodeRef | null;
  note: string | null;
  /** Project the take was made for. */
  project: { id: number; name: string } | null;
  /** Stock-ins only. */
  supplier: SupplierRef | null;
  unitPrice: number | null;
  /** Actual date of the movement, YYYY-MM-DD. */
  date: string;
  /** Insertion date and time (UTC). */
  createdAt: string;
}

/** Movement in the general list: with the part it refers to. */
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
  /** Linked parts. */
  itemCount: number;
}

export interface PricePoint {
  unitPrice: number;
  /** Stock-in date, YYYY-MM-DD. */
  date: string;
}

/** The part at a supplier. */
export interface ItemSupplier {
  id: number;
  supplier: SupplierRef & { website: string | null };
  supplierSku: string | null;
  url: string | null;
  /** Last stock-in with a price from this supplier. */
  lastPrice: PricePoint | null;
}

export interface AppConfig {
  /** ISO 4217 code for prices (e.g. EUR). */
  currency: string;
}

export interface MovementList {
  movements: Movement[];
  total: number;
}

export interface Item extends ItemSummary {
  /** In order: the first one is the cover. */
  images: ItemImage[];
  documents: ItemDocument[];
  /** Stock per location (only rows ≠ 0), the main one first. */
  stockByLocation: StockLine[];
  suppliers: ItemSupplier[];
  /** Last price paid, from any supplier. */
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
  /** Units buildable with current stock (null if the BOM is empty). */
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
  /** Pieces per unit. */
  quantity: number;
  note: string | null;
  /** Last unit price paid, if known. */
  unitPrice: number | null;
  /** Units buildable considering only this line. */
  buildable: number;
}

export interface Project extends ProjectSummary {
  lines: BomLine[];
  /** Estimated cost per unit from the last prices; `missingPrices` = lines without a price. */
  cost: { perBuild: number; missingPrices: number };
}

/** Preview of "Take parts": where it is taken from, line by line. */
export interface ConsumePlan {
  builds: number;
  lines: {
    lineId: number;
    item: { id: number; name: string; unit: string };
    needed: number;
    takes: { location: NodeRef | null; quantity: number }[];
    /** How much is missing (0 if covered). */
    missing: number;
  }[];
  feasible: boolean;
}
