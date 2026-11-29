import type Database from 'better-sqlite3';

const PATHS_CTE = `
  WITH RECURSIVE
    cpath(id, path) AS (
      SELECT id, name FROM categories WHERE parent_id IS NULL
      UNION ALL SELECT c.id, cpath.path || ' ' || c.name FROM categories c JOIN cpath ON c.parent_id = cpath.id),
    lpath(id, path) AS (
      SELECT id, name FROM locations WHERE parent_id IS NULL
      UNION ALL SELECT l.id, lpath.path || ' ' || l.name FROM locations l JOIN lpath ON l.parent_id = lpath.id)`;

const SELECT_DOCS = `
  SELECT i.id, i.name, coalesce(i.sku, ''), coalesce(i.description, ''), coalesce(i.notes, ''),
         coalesce((SELECT group_concat(key || ' ' || value, ' ') FROM json_each(i.parameters)), ''),
         coalesce(cp.path, ''), coalesce(lp.path, ''),
         coalesce((SELECT group_concat(s.name || ' ' || coalesce(x.supplier_sku, ''), ' ')
                     FROM item_suppliers x JOIN suppliers s ON s.id = x.supplier_id
                    WHERE x.item_id = i.id), ''),
         coalesce((SELECT group_concat(t.name, ' ') FROM item_tags it JOIN tags t ON t.id = it.tag_id
                    WHERE it.item_id = i.id), '')
    FROM items i
    LEFT JOIN cpath cp ON cp.id = i.category_id
    LEFT JOIN lpath lp ON lp.id = i.location_id`;

const INSERT = `INSERT INTO items_fts (rowid, name, sku, description, notes, params, category, location, suppliers, tags)`;

/** Keeps items_fts in sync. Called after every write that changes the indexed text. */
export class SearchIndex {
  constructor(private readonly sqlite: Database.Database) {}

  reindex(itemIds: number[]) {
    if (itemIds.length === 0) return;
    const ids = JSON.stringify(itemIds);
    this.sqlite.transaction(() => {
      this.sqlite
        .prepare(`DELETE FROM items_fts WHERE rowid IN (SELECT value FROM json_each(?))`)
        .run(ids);
      this.sqlite
        .prepare(
          `${PATHS_CTE} ${INSERT} ${SELECT_DOCS} WHERE i.id IN (SELECT value FROM json_each(?))`,
        )
        .run(ids);
    })();
  }

  remove(itemId: number) {
    this.sqlite.prepare(`DELETE FROM items_fts WHERE rowid = ?`).run(itemId);
  }

  rebuild() {
    this.sqlite.transaction(() => {
      this.sqlite.exec(`DELETE FROM items_fts`);
      this.sqlite.exec(`${PATHS_CTE} ${INSERT} ${SELECT_DOCS}`);
    })();
  }

  /** Rebuilds if the index doesn't match the data (e.g. after a manual restore). */
  rebuildIfStale() {
    const { a, b } = this.sqlite
      .prepare(`SELECT (SELECT count(*) FROM items) AS a, (SELECT count(*) FROM items_fts) AS b`)
      .get() as { a: number; b: number };
    if (a !== b) this.rebuild();
  }
}

/** Turns the typed text into safe FTS5 terms, with prefix search. */
export function tokenize(q: string): string[] {
  return q
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 12);
}

export const ftsTerm = (token: string) => `"${token.replaceAll('"', '""')}"*`;
export const likeTerm = (token: string) => `%${token.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
