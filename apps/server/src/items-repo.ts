import type Database from 'better-sqlite3';
import type { Item, ItemSummary, NodeRef, TreeNode } from '@open-inventory/shared';
import type { itemInput } from '@open-inventory/shared';
import type { z } from 'zod';
import { notFound } from './errors.js';
import type { FileStore } from './files.js';
import { ImagesRepo } from './images.js';
import { DocumentsRepo } from './documents.js';
import { ProjectsRepo } from './projects.js';
import { STOCK_SQL, StockRepo, type NewMovement } from './stock.js';
import { SuppliersRepo } from './suppliers.js';
import { TagsRepo } from './tags.js';
import { ftsTerm, likeTerm, SearchIndex, tokenize } from './search-index.js';
import { TreeRepo } from './tree.js';

type ItemData = z.output<typeof itemInput>;

interface ItemRow {
  id: number;
  name: string;
  sku: string | null;
  unit: string;
  parameters: string;
  category_id: number | null;
  location_id: number | null;
  description: string | null;
  notes: string | null;
  min_stock: number;
  created_at: string;
  updated_at: string;
  /** List queries only: file_key of the cover photo. */
  cover_key?: string | null;
  /** Computed with STOCK_SQL. */
  stock: number;
}

export interface SearchParams {
  q: string;
  categoryId?: number;
  locationId?: number;
  tagIds?: number[];
  lowStock?: boolean;
  limit: number;
  offset: number;
}

export class ItemsRepo {
  readonly categories: TreeRepo;
  readonly locations: TreeRepo;
  readonly index: SearchIndex;
  readonly images: ImagesRepo;
  readonly stock: StockRepo;
  readonly suppliers: SuppliersRepo;
  readonly documents: DocumentsRepo;
  readonly projects: ProjectsRepo;
  readonly tags: TagsRepo;

  constructor(
    private readonly sqlite: Database.Database,
    private readonly files: FileStore,
  ) {
    this.categories = new TreeRepo(sqlite, 'categories');
    this.locations = new TreeRepo(sqlite, 'locations');
    this.index = new SearchIndex(sqlite);
    this.images = new ImagesRepo(sqlite, files);
    this.stock = new StockRepo(sqlite, () => this.refs().location);
    this.suppliers = new SuppliersRepo(sqlite);
    this.documents = new DocumentsRepo(sqlite, files);
    this.projects = new ProjectsRepo(sqlite, this.stock, this.suppliers, files);
    this.tags = new TagsRepo(sqlite);
  }

  private refs() {
    const toMap = (nodes: TreeNode[]) =>
      new Map(nodes.map((n) => [n.id, { id: n.id, path: n.path }]));
    const cats = toMap(this.categories.list());
    const locs = toMap(this.locations.list());
    return {
      category: (id: number | null): NodeRef | null =>
        id === null ? null : (cats.get(id) ?? null),
      location: (id: number | null): NodeRef | null =>
        id === null ? null : (locs.get(id) ?? null),
    };
  }

  private toSummary(
    r: ItemRow,
    refs: ReturnType<ItemsRepo['refs']>,
    tags: Map<number, ItemSummary['tags']>,
  ): ItemSummary {
    return {
      id: r.id,
      name: r.name,
      sku: r.sku,
      unit: r.unit,
      parameters: JSON.parse(r.parameters) as Record<string, string>,
      category: refs.category(r.category_id),
      location: refs.location(r.location_id),
      coverUrl: r.cover_key ? this.files.imageUrl(r.id, r.cover_key, 'thumb') : null,
      stock: r.stock,
      lowStock: r.min_stock > 0 && r.stock < r.min_stock,
      tags: tags.get(r.id) ?? [],
    };
  }

  get(id: number): Item {
    const r = this.sqlite
      .prepare(`SELECT i.*, ${STOCK_SQL} AS stock FROM items i WHERE i.id = ?`)
      .get(id) as ItemRow | undefined;
    if (!r) throw notFound('Item');
    const images = this.images.list(id);
    return {
      ...this.toSummary(r, this.refs(), this.tags.forItems([id])),
      coverUrl: images[0]?.urls.thumb ?? null,
      images,
      documents: this.documents.list(id),
      stockByLocation: this.stock.byLocation(id),
      suppliers: this.suppliers.links(id),
      lastPrice: this.suppliers.lastPrice(id),
      description: r.description,
      notes: r.notes,
      minStock: r.min_stock,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }

  private checkRefs(data: ItemData) {
    if (data.categoryId !== null) this.categories.get(data.categoryId);
    if (data.locationId !== null) this.locations.get(data.locationId);
  }

  private values(data: ItemData) {
    return [
      data.name,
      data.sku,
      data.description,
      data.notes,
      data.categoryId,
      data.locationId,
      data.unit,
      data.minStock,
      JSON.stringify(data.parameters),
    ];
  }

  /** Creates the part; `initialQuantity` > 0 becomes a stock-in with a reason on the main location. */
  create(data: ItemData, initialQuantity = 0, initialReason?: string): number {
    this.checkRefs(data);
    const id = this.sqlite.transaction(() => {
      const res = this.sqlite
        .prepare(
          `INSERT INTO items (name, sku, description, notes, category_id, location_id, unit, min_stock, parameters)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(...this.values(data));
      const newId = Number(res.lastInsertRowid);
      this.tags.setItemTags(newId, data.tags);
      if (initialQuantity > 0) {
        this.stock.add(newId, {
          type: 'in',
          quantity: initialQuantity,
          locationId: undefined,
          note: initialReason ?? null,
        });
      }
      return newId;
    })();
    this.index.reindex([id]);
    return id;
  }

  update(id: number, data: ItemData) {
    this.assertExists(id);
    this.checkRefs(data);
    this.sqlite.transaction(() => {
      this.sqlite
        .prepare(
          `UPDATE items SET name = ?, sku = ?, description = ?, notes = ?, category_id = ?, location_id = ?,
                            unit = ?, min_stock = ?, parameters = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?`,
        )
        .run(...this.values(data), id);
      this.tags.setItemTags(id, data.tags);
    })();
    this.index.reindex([id]);
  }

  /**
   * Records a movement. For a stock-in with a supplier: the supplier must exist and,
   * if not yet linked to the part, it becomes linked (and the search index is updated).
   */
  addMovement(itemId: number, m: NewMovement) {
    this.assertExists(itemId);
    if (m.supplierId) this.suppliers.get(m.supplierId);
    const movement = this.sqlite.transaction(() => {
      const mv = this.stock.add(itemId, m);
      if (m.supplierId) this.suppliers.ensureLink(itemId, m.supplierId);
      return mv;
    })();
    if (m.supplierId) this.index.reindex([itemId]);
    return movement;
  }

  updateMovement(itemId: number, id: number, u: Parameters<StockRepo['update']>[2]) {
    this.assertExists(itemId);
    if (u.supplierId) this.suppliers.get(u.supplierId);
    const movement = this.sqlite.transaction(() => {
      const mv = this.stock.update(itemId, id, u);
      if (mv.supplier) this.suppliers.ensureLink(itemId, mv.supplier.id);
      return mv;
    })();
    if (movement.supplier) this.index.reindex([itemId]);
    return movement;
  }

  /** Checks that the part exists (404 otherwise). */
  assertExists(id: number) {
    if (!this.sqlite.prepare(`SELECT 1 FROM items WHERE id = ?`).get(id)) throw notFound('Item');
  }

  async remove(id: number) {
    this.assertExists(id);
    this.sqlite.prepare(`DELETE FROM items WHERE id = ?`).run(id); // attachments, tags: ON DELETE CASCADE
    this.tags.removeUnused();
    this.index.remove(id);
    await this.files.removeItem(id);
  }

  /** Single search: free text (FTS5 prefix match + substring on the code) and subtree filters. */
  search({ q, categoryId, locationId, tagIds = [], lowStock, limit, offset }: SearchParams) {
    const where: string[] = [];
    const params: unknown[] = [];
    const tokens = tokenize(q);
    for (const t of tokens) {
      where.push(
        `(i.id IN (SELECT rowid FROM items_fts WHERE items_fts MATCH ?) OR i.sku LIKE ? ESCAPE '\\'
          OR EXISTS (SELECT 1 FROM item_suppliers x WHERE x.item_id = i.id AND x.supplier_sku LIKE ? ESCAPE '\\'))`,
      );
      params.push(ftsTerm(t), likeTerm(t), likeTerm(t));
    }
    if (categoryId !== undefined) {
      where.push(`i.category_id IN (SELECT value FROM json_each(?))`);
      params.push(JSON.stringify(this.categories.subtreeIds(categoryId)));
    }
    if (locationId !== undefined) {
      // Main location, or stock present at that spot (or in its sub-levels).
      const ids = JSON.stringify(this.locations.subtreeIds(locationId));
      where.push(
        `(i.location_id IN (SELECT value FROM json_each(?))
          OR EXISTS (SELECT 1 FROM movements m WHERE m.item_id = i.id
                       AND m.location_id IN (SELECT value FROM json_each(?))
                     GROUP BY m.location_id HAVING round(sum(m.delta), 6) <> 0))`,
      );
      params.push(ids, ids);
    }
    if (tagIds.length) {
      // All selected tags (AND): tags narrow down, across categories.
      where.push(
        `i.id IN (SELECT item_id FROM item_tags WHERE tag_id IN (SELECT value FROM json_each(?))
                   GROUP BY item_id HAVING count(DISTINCT tag_id) = ?)`,
      );
      const unique = [...new Set(tagIds)];
      params.push(JSON.stringify(unique), unique.length);
    }
    if (lowStock) where.push(`(i.min_stock > 0 AND ${STOCK_SQL} < i.min_stock)`);
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    // Exact match on the code first, then alphabetical.
    const order = `ORDER BY (lower(i.sku) = lower(?)) DESC, i.name COLLATE NOCASE, i.id`;

    const total = (
      this.sqlite.prepare(`SELECT count(*) AS n FROM items i ${whereSql}`).get(...params) as {
        n: number;
      }
    ).n;
    const rows = this.sqlite
      .prepare(
        `SELECT i.*, ${STOCK_SQL} AS stock, (SELECT a.file_key FROM attachments a WHERE a.item_id = i.id AND a.kind = 'image'
                       ORDER BY a.sort_order, a.id LIMIT 1) AS cover_key
           FROM items i ${whereSql} ${order} LIMIT ? OFFSET ?`,
      )
      .all(...params, q, limit, offset) as ItemRow[];
    const refs = this.refs();
    const tags = this.tags.forItems(rows.map((r) => r.id));
    return { items: rows.map((r) => this.toSummary(r, refs, tags)), total };
  }

  /** Parameter keys already in use, for suggestions in the form. */
  parameterKeys(): string[] {
    return (
      this.sqlite
        .prepare(
          `SELECT DISTINCT j.key AS k FROM items, json_each(items.parameters) j ORDER BY j.key COLLATE NOCASE`,
        )
        .all() as { k: string }[]
    ).map((r) => r.k);
  }

  units(): string[] {
    return (
      this.sqlite.prepare(`SELECT DISTINCT unit FROM items ORDER BY unit COLLATE NOCASE`).all() as {
        unit: string;
      }[]
    ).map((r) => r.unit);
  }
}
