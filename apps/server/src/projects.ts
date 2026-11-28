import type Database from 'better-sqlite3';
import type {
  BomLine,
  ConsumePlan,
  Project,
  ProjectStatus,
  ProjectSummary,
} from '@open-inventory/shared';
import { HttpError, notFound } from './errors.js';
import type { FileStore } from './files.js';
import { roundQty, STOCK_SQL, type StockRepo } from './stock.js';
import type { SuppliersRepo } from './suppliers.js';

interface ProjectRow {
  id: number;
  name: string;
  description: string | null;
  status: ProjectStatus;
  updated_at: string;
}

interface LineRow {
  id: number;
  project_id: number;
  item_id: number;
  quantity: number;
  note: string | null;
  name: string;
  sku: string | null;
  unit: string;
  stock: number;
  cover_key: string | null;
}

/** Esemplari costruibili: per ogni riga quante volte la giacenza copre la quantità richiesta. */
const buildableOf = (stock: number, qty: number) => Math.max(0, Math.floor(roundQty(stock / qty)));

export class ProjectsRepo {
  constructor(
    private readonly sqlite: Database.Database,
    private readonly stock: StockRepo,
    private readonly suppliers: SuppliersRepo,
    private readonly files: FileStore,
  ) {}

  private lineRows(projectId?: number): LineRow[] {
    return this.sqlite
      .prepare(
        `SELECT b.id, b.project_id, b.item_id, b.quantity, b.note, i.name, i.sku, i.unit,
                ${STOCK_SQL} AS stock,
                (SELECT a.file_key FROM attachments a WHERE a.item_id = i.id AND a.kind = 'image'
                  ORDER BY a.sort_order, a.id LIMIT 1) AS cover_key
           FROM bom_lines b JOIN items i ON i.id = b.item_id
          ${projectId !== undefined ? 'WHERE b.project_id = ?' : ''}
          ORDER BY i.name COLLATE NOCASE`,
      )
      .all(...(projectId !== undefined ? [projectId] : [])) as LineRow[];
  }

  private summary(p: ProjectRow, lines: LineRow[]): ProjectSummary {
    return {
      id: p.id,
      name: p.name,
      description: p.description,
      status: p.status,
      lineCount: lines.length,
      buildable: lines.length
        ? Math.min(...lines.map((l) => buildableOf(l.stock, l.quantity)))
        : null,
      updatedAt: p.updated_at,
    };
  }

  list(): ProjectSummary[] {
    const projects = this.sqlite
      .prepare(
        `SELECT * FROM projects
          ORDER BY CASE status WHEN 'active' THEN 0 WHEN 'planned' THEN 1 ELSE 2 END, name COLLATE NOCASE`,
      )
      .all() as ProjectRow[];
    const byProject = new Map<number, LineRow[]>();
    for (const l of this.lineRows())
      byProject.set(l.project_id, [...(byProject.get(l.project_id) ?? []), l]);
    return projects.map((p) => this.summary(p, byProject.get(p.id) ?? []));
  }

  private row(id: number): ProjectRow {
    const p = this.sqlite.prepare(`SELECT * FROM projects WHERE id = ?`).get(id) as
      ProjectRow | undefined;
    if (!p) throw notFound('Project');
    return p;
  }

  get(id: number): Project {
    const p = this.row(id);
    const rows = this.lineRows(id);
    const lines: BomLine[] = rows.map((l) => ({
      id: l.id,
      item: {
        id: l.item_id,
        name: l.name,
        sku: l.sku,
        unit: l.unit,
        coverUrl: l.cover_key ? this.files.imageUrl(l.item_id, l.cover_key, 'thumb') : null,
        stock: roundQty(l.stock),
      },
      quantity: l.quantity,
      note: l.note,
      unitPrice: this.suppliers.lastPrice(l.item_id)?.unitPrice ?? null,
      buildable: buildableOf(l.stock, l.quantity),
    }));
    const priced = lines.filter((l) => l.unitPrice !== null);
    return {
      ...this.summary(p, rows),
      lines,
      cost: {
        perBuild: roundQty(priced.reduce((sum, l) => sum + l.quantity * l.unitPrice!, 0)),
        missingPrices: lines.length - priced.length,
      },
    };
  }

  create(input: { name: string; description: string | null; status: ProjectStatus }): number {
    const res = this.sqlite
      .prepare(`INSERT INTO projects (name, description, status) VALUES (?, ?, ?)`)
      .run(input.name, input.description, input.status);
    return Number(res.lastInsertRowid);
  }

  update(id: number, input: { name: string; description: string | null; status: ProjectStatus }) {
    this.row(id);
    this.sqlite
      .prepare(
        `UPDATE projects SET name = ?, description = ?, status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      )
      .run(input.name, input.description, input.status, id);
  }

  /** La distinta se ne va con il progetto; i prelievi già fatti restano (senza collegamento). */
  remove(id: number) {
    this.row(id);
    this.sqlite.prepare(`DELETE FROM projects WHERE id = ?`).run(id);
  }

  private touch(id: number) {
    this.sqlite.prepare(`UPDATE projects SET updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(id);
  }

  addLine(projectId: number, input: { itemId: number; quantity: number; note: string | null }) {
    this.row(projectId);
    if (!this.sqlite.prepare(`SELECT 1 FROM items WHERE id = ?`).get(input.itemId))
      throw notFound('Item');
    const exists = this.sqlite
      .prepare(`SELECT 1 FROM bom_lines WHERE project_id = ? AND item_id = ?`)
      .get(projectId, input.itemId);
    if (exists) throw new HttpError(409, 'already_in_bom', 'This part is already in the BOM');
    this.sqlite
      .prepare(`INSERT INTO bom_lines (project_id, item_id, quantity, note) VALUES (?, ?, ?, ?)`)
      .run(projectId, input.itemId, input.quantity, input.note);
    this.touch(projectId);
  }

  private assertLine(projectId: number, lineId: number) {
    if (
      !this.sqlite
        .prepare(`SELECT 1 FROM bom_lines WHERE id = ? AND project_id = ?`)
        .get(lineId, projectId)
    ) {
      throw notFound('BOM line');
    }
  }

  updateLine(projectId: number, lineId: number, input: { quantity: number; note: string | null }) {
    this.assertLine(projectId, lineId);
    this.sqlite
      .prepare(`UPDATE bom_lines SET quantity = ?, note = ? WHERE id = ?`)
      .run(input.quantity, input.note, lineId);
    this.touch(projectId);
  }

  removeLine(projectId: number, lineId: number) {
    this.assertLine(projectId, lineId);
    this.sqlite.prepare(`DELETE FROM bom_lines WHERE id = ?`).run(lineId);
    this.touch(projectId);
  }

  /** Da dove prelevare per `builds` esemplari: prima l'ubicazione principale, poi le altre. */
  plan(projectId: number, builds: number): ConsumePlan {
    this.row(projectId);
    const lines = this.lineRows(projectId).map((l) => {
      const needed = roundQty(l.quantity * builds);
      let left = needed;
      const takes: ConsumePlan['lines'][number]['takes'] = [];
      for (const s of this.stock.byLocation(l.item_id)) {
        if (left <= 0) break;
        if (s.quantity <= 0) continue;
        const q = roundQty(Math.min(left, s.quantity));
        takes.push({ location: s.location, quantity: q });
        left = roundQty(left - q);
      }
      return {
        lineId: l.id,
        item: { id: l.item_id, name: l.name, unit: l.unit },
        needed,
        takes,
        missing: left,
      };
    });
    return { builds, lines, feasible: lines.length > 0 && lines.every((l) => l.missing === 0) };
  }

  /** Preleva tutto o niente: un prelievo per riga e ubicazione, collegato al progetto. */
  consume(projectId: number, input: { builds: number; date?: string; note: string }) {
    return this.sqlite.transaction(() => {
      const plan = this.plan(projectId, input.builds);
      if (plan.lines.length === 0) throw new HttpError(400, 'empty_bom', 'The BOM is empty');
      if (!plan.feasible)
        throw new HttpError(409, 'insufficient_stock', 'Not enough stock for this BOM');
      let count = 0;
      for (const line of plan.lines) {
        for (const take of line.takes) {
          this.stock.add(line.item.id, {
            type: 'out',
            quantity: take.quantity,
            locationId: take.location?.id ?? null,
            note: input.note,
            date: input.date,
            projectId,
          });
          count++;
        }
      }
      this.touch(projectId);
      return { movements: count, plan };
    })();
  }
}
