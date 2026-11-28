import type Database from 'better-sqlite3';
import {
  today,
  type Movement,
  type MovementType,
  type NodeRef,
  type StockLine,
} from '@open-inventory/shared';
import { HttpError, notFound } from './errors.js';

/** Le quantità sono decimali (m, g…): si arrotonda per evitare residui tipo 0.30000000004. */
export const roundQty = (n: number) => Math.round(n * 1e6) / 1e6;

/** Espressione SQL della giacenza totale di `items i`. */
export const STOCK_SQL = `(SELECT round(coalesce(sum(m.delta), 0), 6) FROM movements m WHERE m.item_id = i.id)`;

interface MovementRow {
  id: number;
  item_id: number;
  type: MovementType;
  delta: number;
  location_id: number | null;
  note: string | null;
  supplier_id: number | null;
  supplier_name: string | null;
  project_id: number | null;
  project_name: string | null;
  unit_price: number | null;
  date: string;
  created_at: string;
}

const SELECT_MOVEMENT = `SELECT m.*, s.name AS supplier_name, p.name AS project_name
  FROM movements m LEFT JOIN suppliers s ON s.id = m.supplier_id LEFT JOIN projects p ON p.id = m.project_id`;

export interface NewMovement {
  type: MovementType;
  quantity: number;
  /** undefined = ubicazione principale del componente; null = nessuna ubicazione. */
  locationId?: number | null;
  note: string | null;
  supplierId?: number | null;
  unitPrice?: number | null;
  /** YYYY-MM-DD; omessa = oggi. */
  date?: string;
  projectId?: number | null;
}

export class StockRepo {
  constructor(
    private readonly sqlite: Database.Database,
    /** Restituisce un risolutore id → percorso, costruito una volta per operazione. */
    private readonly locationRefs: () => (id: number | null) => NodeRef | null,
  ) {}

  private primaryLocation(itemId: number): number | null {
    const r = this.sqlite.prepare(`SELECT location_id FROM items WHERE id = ?`).get(itemId) as
      { location_id: number | null } | undefined;
    if (!r) throw notFound('Item');
    return r.location_id;
  }

  /** Giacenza in una ubicazione (null = senza ubicazione). */
  quantityAt(itemId: number, locationId: number | null): number {
    const r = this.sqlite
      .prepare(
        `SELECT coalesce(sum(delta), 0) AS q FROM movements WHERE item_id = ? AND location_id IS ?`,
      )
      .get(itemId, locationId) as { q: number };
    return roundQty(r.q);
  }

  byLocation(itemId: number): StockLine[] {
    const primary = this.primaryLocation(itemId);
    const rows = this.sqlite
      .prepare(
        `SELECT location_id, sum(delta) AS q FROM movements WHERE item_id = ? GROUP BY location_id`,
      )
      .all(itemId) as { location_id: number | null; q: number }[];
    const ref = this.locationRefs();
    return rows
      .map((r) => ({ id: r.location_id, quantity: roundQty(r.q) }))
      .filter((r) => r.quantity !== 0)
      .sort((a, b) => Number(b.id === primary) - Number(a.id === primary))
      .map((r) => ({ location: ref(r.id), quantity: r.quantity }));
  }

  add(itemId: number, m: NewMovement): Movement {
    const locationId = m.locationId === undefined ? this.primaryLocation(itemId) : m.locationId;
    if (locationId !== null && !this.locationRefs()(locationId)) throw notFound('Location');

    return this.sqlite.transaction(() => {
      const current = this.quantityAt(itemId, locationId);
      let delta: number;
      if (m.type === 'in') delta = m.quantity;
      else if (m.type === 'out') {
        if (m.quantity > current) {
          throw new HttpError(
            409,
            'insufficient_stock',
            `Only ${current} available in this location`,
          );
        }
        delta = -m.quantity;
      } else delta = roundQty(m.quantity - current);

      if (delta === 0) throw new HttpError(400, 'no_change', 'Quantity does not change the stock');
      const res = this.sqlite
        .prepare(
          `INSERT INTO movements (item_id, location_id, type, delta, note, supplier_id, unit_price, date, project_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          itemId,
          locationId,
          m.type,
          roundQty(delta),
          m.note,
          m.supplierId ?? null,
          m.unitPrice ?? null,
          m.date ?? today(),
          m.projectId ?? null,
        );
      return this.get(itemId, Number(res.lastInsertRowid));
    })();
  }

  private toMovement(r: MovementRow, ref = this.locationRefs()): Movement {
    return {
      id: r.id,
      type: r.type,
      delta: roundQty(r.delta),
      location: ref(r.location_id),
      note: r.note,
      supplier: r.supplier_id !== null ? { id: r.supplier_id, name: r.supplier_name ?? '' } : null,
      project: r.project_id !== null ? { id: r.project_id, name: r.project_name ?? '' } : null,
      unitPrice: r.unit_price,
      date: r.date,
      createdAt: r.created_at,
    };
  }

  get(itemId: number, id: number): Movement {
    const r = this.sqlite
      .prepare(`${SELECT_MOVEMENT} WHERE m.id = ? AND m.item_id = ?`)
      .get(id, itemId) as MovementRow | undefined;
    if (!r) throw notFound('Movement');
    return this.toMovement(r);
  }

  list(itemId: number, limit: number, offset: number) {
    this.primaryLocation(itemId);
    const total = (
      this.sqlite.prepare(`SELECT count(*) AS n FROM movements WHERE item_id = ?`).get(itemId) as {
        n: number;
      }
    ).n;
    const rows = this.sqlite
      .prepare(
        `${SELECT_MOVEMENT} WHERE m.item_id = ? ORDER BY m.date DESC, m.id DESC LIMIT ? OFFSET ?`,
      )
      .all(itemId, limit, offset) as MovementRow[];
    const ref = this.locationRefs();
    return { movements: rows.map((r) => this.toMovement(r, ref)), total };
  }

  /** Rifiuta l'operazione se una delle ubicazioni toccate finisce sotto zero. */
  private assertNonNegative(itemId: number, locationIds: (number | null)[]) {
    for (const loc of new Set(locationIds)) {
      if (this.quantityAt(itemId, loc) < 0) {
        throw new HttpError(409, 'insufficient_stock', 'This change would make the stock negative');
      }
    }
  }

  /**
   * Modifica un movimento. Il tipo non cambia; per un inventario cambia solo il motivo.
   * `locationId` undefined = invariata.
   */
  update(
    itemId: number,
    id: number,
    u: {
      quantity?: number;
      locationId?: number | null;
      note: string;
      supplierId: number | null;
      unitPrice: number | null;
      date?: string;
    },
  ): Movement {
    return this.sqlite.transaction(() => {
      const old = this.get(itemId, id);
      const oldLocation = old.location?.id ?? null;
      if (old.type === 'adjust') {
        this.sqlite
          .prepare(`UPDATE movements SET note = ?, date = coalesce(?, date) WHERE id = ?`)
          .run(u.note, u.date ?? null, id);
        return this.get(itemId, id);
      }
      const location = u.locationId === undefined ? oldLocation : u.locationId;
      if (location !== null && !this.locationRefs()(location)) throw notFound('Location');
      const qty = u.quantity ?? Math.abs(old.delta);
      const delta = old.type === 'in' ? qty : -qty;
      const isIn = old.type === 'in';
      this.sqlite
        .prepare(
          `UPDATE movements SET delta = ?, location_id = ?, note = ?, supplier_id = ?, unit_price = ?, date = coalesce(?, date) WHERE id = ?`,
        )
        .run(
          roundQty(delta),
          location,
          u.note,
          isIn ? u.supplierId : null,
          isIn ? u.unitPrice : null,
          u.date ?? null,
          id,
        );
      this.assertNonNegative(itemId, [oldLocation, location]);
      return this.get(itemId, id);
    })();
  }

  /** Elimina un movimento, purché nessuna giacenza diventi negativa. */
  remove(itemId: number, id: number) {
    this.sqlite.transaction(() => {
      const m = this.get(itemId, id);
      this.sqlite.prepare(`DELETE FROM movements WHERE id = ?`).run(id);
      this.assertNonNegative(itemId, [m.location?.id ?? null]);
    })();
  }

  /** Elenco generale con filtri; `locationIds` = sottoalbero già risolto. */
  listAll(f: {
    itemId?: number;
    type?: MovementType;
    locationIds?: number[];
    supplierId?: number;
    projectId?: number;
    limit: number;
    offset: number;
  }) {
    const where: string[] = [];
    const params: unknown[] = [];
    if (f.itemId !== undefined) {
      where.push('m.item_id = ?');
      params.push(f.itemId);
    }
    if (f.type) {
      where.push('m.type = ?');
      params.push(f.type);
    }
    if (f.locationIds) {
      where.push('m.location_id IN (SELECT value FROM json_each(?))');
      params.push(JSON.stringify(f.locationIds));
    }
    if (f.supplierId !== undefined) {
      where.push('m.supplier_id = ?');
      params.push(f.supplierId);
    }
    if (f.projectId !== undefined) {
      where.push('m.project_id = ?');
      params.push(f.projectId);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = (
      this.sqlite.prepare(`SELECT count(*) AS n FROM movements m ${whereSql}`).get(...params) as {
        n: number;
      }
    ).n;
    const rows = this.sqlite
      .prepare(
        `SELECT m.*, s.name AS supplier_name, p.name AS project_name, i.name AS item_name, i.unit AS item_unit
           FROM movements m
           JOIN items i ON i.id = m.item_id
           LEFT JOIN suppliers s ON s.id = m.supplier_id
           LEFT JOIN projects p ON p.id = m.project_id
           ${whereSql} ORDER BY m.date DESC, m.id DESC LIMIT ? OFFSET ?`,
      )
      .all(...params, f.limit, f.offset) as (MovementRow & {
      item_name: string;
      item_unit: string;
    })[];
    const ref = this.locationRefs();
    return {
      movements: rows.map((r) => ({
        ...this.toMovement(r, ref),
        item: { id: r.item_id, name: r.item_name, unit: r.item_unit },
      })),
      total,
    };
  }
}
