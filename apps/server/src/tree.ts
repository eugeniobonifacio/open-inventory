import type Database from 'better-sqlite3';
import type { TreeKind, TreeNode } from '@open-inventory/shared';
import { HttpError, notFound } from './errors.js';

/**
 * Operations shared by the two hierarchical tables (categories and locations).
 * The table name only ever comes from TreeKind, never from user input.
 */
export class TreeRepo {
  private readonly itemFk: string;

  constructor(
    private readonly sqlite: Database.Database,
    readonly kind: TreeKind,
  ) {
    this.itemFk = kind === 'categories' ? 'category_id' : 'location_id';
  }

  list(): TreeNode[] {
    const rows = this.sqlite
      .prepare(
        `SELECT n.id, n.name, n.parent_id AS parentId, n.description,
                (SELECT count(*) FROM items i WHERE i.${this.itemFk} = n.id) AS itemCount
           FROM ${this.kind} n`,
      )
      .all() as Omit<TreeNode, 'path'>[];
    const byId = new Map(rows.map((r) => [r.id, r]));
    const pathOf = (node: Omit<TreeNode, 'path'>): string[] => {
      const path: string[] = [];
      const seen = new Set<number>();
      for (
        let n: typeof node | undefined = node;
        n && !seen.has(n.id);
        n = byId.get(n.parentId ?? -1)
      ) {
        seen.add(n.id);
        path.unshift(n.name);
      }
      return path;
    };
    return rows
      .map((r) => ({ ...r, path: pathOf(r) }))
      .sort((a, b) =>
        a.path
          .join('\u0000')
          .localeCompare(b.path.join('\u0000'), undefined, { sensitivity: 'base', numeric: true }),
      );
  }

  get(id: number): TreeNode {
    const node = this.list().find((n) => n.id === id);
    if (!node) throw notFound(this.kind === 'categories' ? 'Category' : 'Location');
    return node;
  }

  /** Ids of the node and all its descendants. */
  subtreeIds(id: number): number[] {
    return (
      this.sqlite
        .prepare(
          `WITH RECURSIVE sub(id) AS (
             SELECT id FROM ${this.kind} WHERE id = ?
             UNION SELECT n.id FROM ${this.kind} n JOIN sub ON n.parent_id = sub.id)
           SELECT id FROM sub`,
        )
        .all(id) as { id: number }[]
    ).map((r) => r.id);
  }

  create(input: { name: string; parentId: number | null; description: string | null }): number {
    if (input.parentId !== null) this.get(input.parentId);
    const res = this.sqlite
      .prepare(`INSERT INTO ${this.kind} (name, parent_id, description) VALUES (?, ?, ?)`)
      .run(input.name, input.parentId, input.description);
    return Number(res.lastInsertRowid);
  }

  update(id: number, input: { name: string; parentId: number | null; description: string | null }) {
    this.get(id);
    if (input.parentId !== null) {
      this.get(input.parentId);
      if (this.subtreeIds(id).includes(input.parentId)) {
        throw new HttpError(409, 'cycle', 'A node cannot be moved inside itself');
      }
    }
    this.sqlite
      .prepare(
        `UPDATE ${this.kind} SET name = ?, parent_id = ?, description = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      )
      .run(input.name, input.parentId, input.description, id);
  }

  remove(id: number) {
    this.get(id);
    const children = this.sqlite
      .prepare(`SELECT count(*) AS n FROM ${this.kind} WHERE parent_id = ?`)
      .get(id) as { n: number };
    if (children.n > 0) {
      throw new HttpError(409, 'has_children', 'Remove or move the sub-entries first');
    }
    // Linked parts stay, without category/location (FK ON DELETE SET NULL).
    this.sqlite.prepare(`DELETE FROM ${this.kind} WHERE id = ?`).run(id);
  }

  /** Resolves a path by name (case-insensitive), creating the missing levels. */
  ensurePath(path: string[]): number {
    return this.sqlite.transaction(() => {
      let parentId: number | null = null;
      for (const name of path) {
        const found = this.sqlite
          .prepare(
            `SELECT id FROM ${this.kind} WHERE coalesce(parent_id, 0) = coalesce(?, 0) AND name = ? COLLATE NOCASE`,
          )
          .get(parentId, name) as { id: number } | undefined;
        parentId = found ? found.id : this.create({ name, parentId, description: null });
      }
      return parentId as number;
    })();
  }

  /** Ids of the parts linked to the subtree (to reindex them after a rename). */
  itemIdsInSubtree(id: number): number[] {
    const ids = this.subtreeIds(id);
    return (
      this.sqlite
        .prepare(`SELECT id FROM items WHERE ${this.itemFk} IN (SELECT value FROM json_each(?))`)
        .all(JSON.stringify(ids)) as { id: number }[]
    ).map((r) => r.id);
  }
}
