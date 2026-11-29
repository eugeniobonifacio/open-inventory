import type Database from 'better-sqlite3';
import type { Tag, TagRef } from '@open-inventory/shared';
import { notFound } from './errors.js';

/**
 * Free tags. Names are unique case-insensitively ("SMD" = "smd": the first spelling wins).
 * Tags that no longer have parts are removed automatically, so the list stays clean.
 */
export class TagsRepo {
  constructor(private readonly sqlite: Database.Database) {}

  list(): Tag[] {
    return this.sqlite
      .prepare(
        `SELECT t.id, t.name, (SELECT count(*) FROM item_tags x WHERE x.tag_id = t.id) AS itemCount
           FROM tags t ORDER BY t.name COLLATE NOCASE`,
      )
      .all() as Tag[];
  }

  get(id: number): Tag {
    const t = this.list().find((x) => x.id === id);
    if (!t) throw notFound('Tag');
    return t;
  }

  /** Tags of several parts at once (for lists), sorted by name. */
  forItems(itemIds: number[]): Map<number, TagRef[]> {
    const map = new Map<number, TagRef[]>(itemIds.map((id) => [id, []]));
    if (itemIds.length === 0) return map;
    const rows = this.sqlite
      .prepare(
        `SELECT x.item_id AS itemId, t.id, t.name FROM item_tags x JOIN tags t ON t.id = x.tag_id
          WHERE x.item_id IN (SELECT value FROM json_each(?)) ORDER BY t.name COLLATE NOCASE`,
      )
      .all(JSON.stringify(itemIds)) as (TagRef & { itemId: number })[];
    for (const r of rows) map.get(r.itemId)?.push({ id: r.id, name: r.name });
    return map;
  }

  /** Replaces the part's tags, creating the missing ones. Call inside a transaction. */
  setItemTags(itemId: number, names: string[]) {
    const ids = new Set<number>();
    for (const name of names) {
      const existing = this.sqlite
        .prepare(`SELECT id FROM tags WHERE name = ? COLLATE NOCASE`)
        .get(name) as { id: number } | undefined;
      ids.add(
        existing
          ? existing.id
          : Number(
              this.sqlite.prepare(`INSERT INTO tags (name) VALUES (?)`).run(name).lastInsertRowid,
            ),
      );
    }
    this.sqlite.prepare(`DELETE FROM item_tags WHERE item_id = ?`).run(itemId);
    const insert = this.sqlite.prepare(`INSERT INTO item_tags (item_id, tag_id) VALUES (?, ?)`);
    for (const id of ids) insert.run(itemId, id);
    this.removeUnused();
  }

  removeUnused() {
    this.sqlite.prepare(`DELETE FROM tags WHERE id NOT IN (SELECT tag_id FROM item_tags)`).run();
  }

  itemIdsOf(tagId: number): number[] {
    return (
      this.sqlite.prepare(`SELECT item_id FROM item_tags WHERE tag_id = ?`).all(tagId) as {
        item_id: number;
      }[]
    ).map((r) => r.item_id);
  }

  /**
   * Renames a tag. If another tag already has that name, the two are merged into it.
   * Returns the surviving tag id.
   */
  rename(id: number, name: string): number {
    this.get(id);
    return this.sqlite.transaction(() => {
      const other = this.sqlite
        .prepare(`SELECT id FROM tags WHERE name = ? COLLATE NOCASE AND id <> ?`)
        .get(name, id) as { id: number } | undefined;
      if (!other) {
        this.sqlite.prepare(`UPDATE tags SET name = ? WHERE id = ?`).run(name, id);
        return id;
      }
      this.sqlite
        .prepare(
          `INSERT OR IGNORE INTO item_tags (item_id, tag_id) SELECT item_id, ? FROM item_tags WHERE tag_id = ?`,
        )
        .run(other.id, id);
      this.sqlite.prepare(`DELETE FROM tags WHERE id = ?`).run(id);
      return other.id;
    })();
  }

  /** Removes the tag from every part. */
  remove(id: number) {
    this.get(id);
    this.sqlite.prepare(`DELETE FROM tags WHERE id = ?`).run(id); // item_tags: ON DELETE CASCADE
  }
}
