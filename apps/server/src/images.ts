import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import sharp, { type Metadata, type ResizeOptions, type Sharp } from 'sharp';
import type { ItemImage } from '@open-inventory/shared';
import { HttpError, notFound } from './errors.js';
import type { FileStore } from './files.js';

const ACCEPTED_FORMATS = new Set(['jpeg', 'png', 'webp', 'gif', 'avif', 'heif', 'tiff']);

interface ImageRow {
  id: number;
  item_id: number;
  file_key: string;
  width: number;
  height: number;
}

/**
 * Normalizza una foto: orientamento da EXIF, metadati rimossi (niente GPS nei file serviti),
 * tre varianti per uso diverso. Il formato è verificato dal contenuto, non dal MIME dichiarato.
 */
export async function processImage(input: Buffer) {
  let meta: Metadata;
  try {
    meta = await sharp(input).metadata();
  } catch {
    throw new HttpError(415, 'unsupported_image', 'File is not a supported image');
  }
  if (!meta.format || !ACCEPTED_FORMATS.has(meta.format)) {
    throw new HttpError(
      415,
      'unsupported_image',
      `Unsupported image format: ${meta.format ?? 'unknown'}`,
    );
  }
  const base = () => sharp(input, { failOn: 'error' }).rotate();
  const fit = (side: number) => ({
    width: side,
    height: side,
    fit: 'inside' as const,
    withoutEnlargement: true,
  });

  try {
    return await render(base, fit);
  } catch {
    throw new HttpError(415, 'unsupported_image', `Cannot decode ${meta.format} image`);
  }
}

async function render(base: () => Sharp, fit: (side: number) => ResizeOptions) {
  const full = await base()
    .resize(fit(2560))
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
  const [medium, thumb] = await Promise.all([
    base().resize(fit(1280)).webp({ quality: 80 }).toBuffer(),
    base().resize(fit(320)).webp({ quality: 75 }).toBuffer(),
  ]);
  return { full: full.data, medium, thumb, width: full.info.width, height: full.info.height };
}

export class ImagesRepo {
  constructor(
    private readonly sqlite: Database.Database,
    private readonly files: FileStore,
  ) {}

  toImage(r: ImageRow): ItemImage {
    return {
      id: r.id,
      width: r.width,
      height: r.height,
      urls: {
        thumb: this.files.imageUrl(r.item_id, r.file_key, 'thumb'),
        medium: this.files.imageUrl(r.item_id, r.file_key, 'medium'),
        full: this.files.imageUrl(r.item_id, r.file_key, 'full'),
      },
    };
  }

  list(itemId: number): ItemImage[] {
    const rows = this.sqlite
      .prepare(
        `SELECT id, item_id, file_key, width, height FROM attachments
          WHERE item_id = ? AND kind = 'image' ORDER BY sort_order, id`,
      )
      .all(itemId) as ImageRow[];
    return rows.map((r) => this.toImage(r));
  }

  /** Salva la foto in coda. */
  async add(itemId: number, input: Buffer, originalName: string | null): Promise<ItemImage> {
    const img = await processImage(input);
    const key = randomUUID();
    await this.files.writeImage(itemId, key, img);
    try {
      const id = this.sqlite.transaction(() => {
        const { hi } = this.sqlite
          .prepare(
            `SELECT coalesce(max(sort_order), -1) AS hi FROM attachments WHERE item_id = ? AND kind = 'image'`,
          )
          .get(itemId) as { hi: number };
        const res = this.sqlite
          .prepare(
            `INSERT INTO attachments (item_id, kind, file_key, original_name, mime_type, size, width, height, sort_order)
             VALUES (?, 'image', ?, ?, 'image/jpeg', ?, ?, ?, ?)`,
          )
          .run(itemId, key, originalName, img.full.length, img.width, img.height, hi + 1);
        return Number(res.lastInsertRowid);
      })();
      return this.get(itemId, id);
    } catch (err) {
      await this.files.removeImage(itemId, key);
      throw err;
    }
  }

  private row(itemId: number, id: number) {
    const r = this.sqlite
      .prepare(
        `SELECT id, item_id, file_key, width, height FROM attachments WHERE id = ? AND item_id = ? AND kind = 'image'`,
      )
      .get(id, itemId) as ImageRow | undefined;
    if (!r) throw notFound('Image');
    return r;
  }

  get(itemId: number, id: number) {
    return this.toImage(this.row(itemId, id));
  }

  /** Sostituisce il contenuto (es. dopo un ritaglio) mantenendo id e posizione. */
  async replace(itemId: number, id: number, input: Buffer): Promise<ItemImage> {
    const old = this.row(itemId, id);
    const img = await processImage(input);
    const key = randomUUID();
    await this.files.writeImage(itemId, key, img);
    this.sqlite
      .prepare(`UPDATE attachments SET file_key = ?, size = ?, width = ?, height = ? WHERE id = ?`)
      .run(key, img.full.length, img.width, img.height, id);
    // Nuovo file_key → nuovi URL: la cache "immutable" del browser resta corretta.
    await this.files.removeImage(itemId, old.file_key);
    return this.get(itemId, id);
  }

  async remove(itemId: number, id: number) {
    const r = this.row(itemId, id);
    this.sqlite.prepare(`DELETE FROM attachments WHERE id = ?`).run(id);
    await this.files.removeImage(itemId, r.file_key);
  }

  /** Nuovo ordine completo: deve contenere esattamente le foto del componente. */
  reorder(itemId: number, ids: number[]) {
    const current = this.list(itemId).map((i) => i.id);
    const same =
      ids.length === current.length &&
      new Set(ids).size === ids.length &&
      ids.every((id) => current.includes(id));
    if (!same)
      throw new HttpError(
        400,
        'bad_order',
        'The list must contain each image of the item exactly once',
      );
    const stmt = this.sqlite.prepare(`UPDATE attachments SET sort_order = ? WHERE id = ?`);
    this.sqlite.transaction(() => ids.forEach((id, i) => stmt.run(i, id)))();
    return this.list(itemId);
  }
}
