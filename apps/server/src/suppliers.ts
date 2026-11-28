import type Database from 'better-sqlite3';
import type { ItemSupplier, PricePoint, Supplier, SupplierRef } from '@open-inventory/shared';
import { notFound } from './errors.js';

interface LinkRow {
  id: number;
  supplier_id: number;
  name: string;
  website: string | null;
  supplier_sku: string | null;
  url: string | null;
}

/** Ultimo carico con prezzo (per componente, opzionalmente per fornitore). */
const LAST_PRICE_SQL = `
  SELECT m.unit_price AS unitPrice, m.date AS date, m.supplier_id AS supplierId, s.name AS supplierName
    FROM movements m LEFT JOIN suppliers s ON s.id = m.supplier_id
   WHERE m.item_id = ? AND m.type = 'in' AND m.unit_price IS NOT NULL`;

export class SuppliersRepo {
  constructor(private readonly sqlite: Database.Database) {}

  list(): Supplier[] {
    return this.sqlite
      .prepare(
        `SELECT s.id, s.name, s.website, s.notes,
                (SELECT count(*) FROM item_suppliers x WHERE x.supplier_id = s.id) AS itemCount
           FROM suppliers s ORDER BY s.name COLLATE NOCASE`,
      )
      .all() as Supplier[];
  }

  get(id: number): Supplier {
    const s = this.list().find((x) => x.id === id);
    if (!s) throw notFound('Supplier');
    return s;
  }

  create(input: { name: string; website: string | null; notes: string | null }): number {
    const res = this.sqlite
      .prepare(`INSERT INTO suppliers (name, website, notes) VALUES (?, ?, ?)`)
      .run(input.name, input.website, input.notes);
    return Number(res.lastInsertRowid);
  }

  update(id: number, input: { name: string; website: string | null; notes: string | null }) {
    this.get(id);
    this.sqlite
      .prepare(
        `UPDATE suppliers SET name = ?, website = ?, notes = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      )
      .run(input.name, input.website, input.notes, id);
  }

  /** Un fornitore collegato a componenti non si elimina (FK RESTRICT → 409 in_use). */
  remove(id: number) {
    this.get(id);
    this.sqlite.prepare(`DELETE FROM suppliers WHERE id = ?`).run(id);
  }

  itemIdsOf(supplierId: number): number[] {
    return (
      this.sqlite
        .prepare(`SELECT item_id FROM item_suppliers WHERE supplier_id = ?`)
        .all(supplierId) as {
        item_id: number;
      }[]
    ).map((r) => r.item_id);
  }

  // --- Collegamenti componente ↔ fornitore ---

  private lastPriceFor(itemId: number, supplierId: number): PricePoint | null {
    const r = this.sqlite
      .prepare(`${LAST_PRICE_SQL} AND m.supplier_id = ? ORDER BY m.date DESC, m.id DESC LIMIT 1`)
      .get(itemId, supplierId) as { unitPrice: number; date: string } | undefined;
    return r ? { unitPrice: r.unitPrice, date: r.date } : null;
  }

  lastPrice(itemId: number): (PricePoint & { supplier: SupplierRef | null }) | null {
    const r = this.sqlite
      .prepare(`${LAST_PRICE_SQL} ORDER BY m.date DESC, m.id DESC LIMIT 1`)
      .get(itemId) as
      | { unitPrice: number; date: string; supplierId: number | null; supplierName: string | null }
      | undefined;
    if (!r) return null;
    return {
      unitPrice: r.unitPrice,
      date: r.date,
      supplier: r.supplierId !== null ? { id: r.supplierId, name: r.supplierName ?? '' } : null,
    };
  }

  links(itemId: number): ItemSupplier[] {
    const rows = this.sqlite
      .prepare(
        `SELECT x.id, x.supplier_id, s.name, s.website, x.supplier_sku, x.url
           FROM item_suppliers x JOIN suppliers s ON s.id = x.supplier_id
          WHERE x.item_id = ? ORDER BY s.name COLLATE NOCASE`,
      )
      .all(itemId) as LinkRow[];
    return rows.map((r) => ({
      id: r.id,
      supplier: { id: r.supplier_id, name: r.name, website: r.website },
      supplierSku: r.supplier_sku,
      url: r.url,
      lastPrice: this.lastPriceFor(itemId, r.supplier_id),
    }));
  }

  link(itemId: number, linkId: number): ItemSupplier {
    const l = this.links(itemId).find((x) => x.id === linkId);
    if (!l) throw notFound('Supplier link');
    return l;
  }

  addLink(
    itemId: number,
    input: { supplierId: number; supplierSku: string | null; url: string | null },
  ): number {
    this.get(input.supplierId);
    const res = this.sqlite
      .prepare(
        `INSERT INTO item_suppliers (item_id, supplier_id, supplier_sku, url) VALUES (?, ?, ?, ?)`,
      )
      .run(itemId, input.supplierId, input.supplierSku, input.url);
    return Number(res.lastInsertRowid);
  }

  updateLink(
    itemId: number,
    linkId: number,
    input: { supplierId: number; supplierSku: string | null; url: string | null },
  ) {
    this.link(itemId, linkId);
    this.get(input.supplierId);
    this.sqlite
      .prepare(`UPDATE item_suppliers SET supplier_id = ?, supplier_sku = ?, url = ? WHERE id = ?`)
      .run(input.supplierId, input.supplierSku, input.url, linkId);
  }

  removeLink(itemId: number, linkId: number) {
    this.link(itemId, linkId);
    this.sqlite.prepare(`DELETE FROM item_suppliers WHERE id = ?`).run(linkId);
  }

  /** Dopo un carico da un fornitore non ancora collegato, il collegamento si crea da solo. */
  ensureLink(itemId: number, supplierId: number) {
    this.sqlite
      .prepare(`INSERT OR IGNORE INTO item_suppliers (item_id, supplier_id) VALUES (?, ?)`)
      .run(itemId, supplierId);
  }
}
