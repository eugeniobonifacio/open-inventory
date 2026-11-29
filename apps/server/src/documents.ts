import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import sharp from 'sharp';
import { DOCUMENT_LIMITS, type ItemDocument } from '@open-inventory/shared';
import { HttpError, notFound } from './errors.js';
import type { FileStore } from './files.js';

interface DocRow {
  id: number;
  item_id: number;
  file_key: string;
  original_name: string | null;
  mime_type: string;
  size: number;
  title: string | null;
  doc_type: string | null;
  source_url: string | null;
  has_thumb: number;
  created_at: string;
}

/** Types the browser can open safely: PDF and raster images, detected from the content. */
export const INLINE_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

/**
 * Real type from the content, not from the name or the declared MIME type. Anything that is not a PDF
 * or a raster image is treated as a binary to download (never interpreted by the browser: no HTML/SVG/JS).
 */
export async function sniffMime(data: Buffer): Promise<string> {
  if (data.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  try {
    const { format } = await sharp(data).metadata();
    const map: Record<string, string> = {
      jpeg: 'image/jpeg',
      png: 'image/png',
      webp: 'image/webp',
      gif: 'image/gif',
    };
    if (format && map[format]) return map[format];
  } catch {
    // not an image
  }
  return 'application/octet-stream';
}

/** File name from Content-Disposition or from the last segment of the URL. */
export function fileNameFrom(url: string, disposition: string | null): string | null {
  const star = disposition?.match(/filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i)?.[1];
  const plain = disposition?.match(/filename\s*=\s*"?([^";]+)"?/i)?.[1];
  let name = star ? safeDecode(star.trim()) : plain?.trim();
  if (!name) {
    try {
      name = safeDecode(new URL(url).pathname.split('/').filter(Boolean).at(-1) ?? '');
    } catch {
      name = '';
    }
  }
  // Strip path separators and control characters from the name (it never ends up on disk, but it goes into a header).
  // eslint-disable-next-line no-control-regex
  name = name.replace(/[\\/\u0000-\u001f]/g, '').trim();
  return name ? name.slice(0, 200) : null;
}

const safeDecode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

export class DocumentsRepo {
  constructor(
    private readonly sqlite: Database.Database,
    private readonly files: FileStore,
  ) {}

  private toDoc(r: DocRow): ItemDocument {
    return {
      id: r.id,
      title: r.title ?? r.original_name ?? `#${r.id}`,
      docType: r.doc_type,
      fileName: r.original_name,
      mimeType: r.mime_type,
      size: r.size,
      sourceUrl: r.source_url,
      url: `/api/items/${r.item_id}/documents/${r.id}/file`,
      thumbUrl: r.has_thumb ? this.files.docThumbUrl(r.item_id, r.file_key) : null,
      createdAt: r.created_at,
    };
  }

  private row(itemId: number, id: number): DocRow {
    const r = this.sqlite
      .prepare(`SELECT * FROM attachments WHERE id = ? AND item_id = ? AND kind = 'document'`)
      .get(id, itemId) as DocRow | undefined;
    if (!r) throw notFound('Document');
    return r;
  }

  list(itemId: number): ItemDocument[] {
    const rows = this.sqlite
      .prepare(
        `SELECT * FROM attachments WHERE item_id = ? AND kind = 'document'
          ORDER BY coalesce(doc_type, 'zzz') COLLATE NOCASE, coalesce(title, original_name) COLLATE NOCASE, id`,
      )
      .all(itemId) as DocRow[];
    return rows.map((r) => this.toDoc(r));
  }

  get(itemId: number, id: number) {
    return this.toDoc(this.row(itemId, id));
  }

  /** Path, name and type for serving the file. */
  file(itemId: number, id: number) {
    const r = this.row(itemId, id);
    return {
      path: this.files.docPath(itemId, r.file_key),
      name: r.original_name,
      mime: r.mime_type,
    };
  }

  async add(
    itemId: number,
    data: Buffer,
    meta: {
      fileName: string | null;
      title: string | null;
      docType: string | null;
      sourceUrl?: string | null;
    },
  ): Promise<ItemDocument> {
    if (data.length === 0) throw new HttpError(400, 'empty_file', 'The file is empty');
    if (data.length > DOCUMENT_LIMITS.maxBytes)
      throw new HttpError(413, 'too_large', 'File is too large');
    const mime = await sniffMime(data);
    const key = randomUUID();
    await this.files.writeDoc(itemId, key, data);
    try {
      const res = this.sqlite
        .prepare(
          `INSERT INTO attachments (item_id, kind, file_key, original_name, mime_type, size, title, doc_type, source_url)
           VALUES (?, 'document', ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          itemId,
          key,
          meta.fileName,
          mime,
          data.length,
          meta.title,
          meta.docType,
          meta.sourceUrl ?? null,
        );
      return this.get(itemId, Number(res.lastInsertRowid));
    } catch (err) {
      await this.files.removeDoc(itemId, key);
      throw err;
    }
  }

  /** Downloads a document from a URL (e.g. the datasheet on the manufacturer's site). */
  async addFromUrl(
    itemId: number,
    input: { url: string; title: string | null; docType: string | null },
  ) {
    let res: Response;
    try {
      res = await fetch(input.url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(DOCUMENT_LIMITS.fetchTimeoutMs),
        headers: { 'user-agent': 'OpenInventory/1.0 (+document import)', accept: '*/*' },
      });
    } catch {
      throw new HttpError(502, 'fetch_failed', 'Could not reach the address');
    }
    if (!res.ok) throw new HttpError(502, 'fetch_failed', `The address answered ${res.status}`);
    const declared = res.headers.get('content-length');
    if (declared && Number(declared) > DOCUMENT_LIMITS.maxBytes) {
      throw new HttpError(413, 'too_large', 'File is too large');
    }
    const data = await readLimited(res, DOCUMENT_LIMITS.maxBytes);
    // Many datasheet links lead to a web page, not to the file.
    const head = data.subarray(0, 512).toString('latin1').trimStart().toLowerCase();
    if (
      (res.headers.get('content-type') ?? '').includes('text/html') ||
      head.startsWith('<!doctype html') ||
      head.startsWith('<html')
    ) {
      throw new HttpError(422, 'not_a_file', 'The address returned a web page, not a file');
    }
    return this.add(itemId, data, {
      fileName: fileNameFrom(res.url || input.url, res.headers.get('content-disposition')),
      title: input.title,
      docType: input.docType,
      sourceUrl: input.url,
    });
  }

  update(itemId: number, id: number, meta: { title: string | null; docType: string | null }) {
    this.row(itemId, id);
    this.sqlite
      .prepare(`UPDATE attachments SET title = ?, doc_type = ? WHERE id = ?`)
      .run(meta.title, meta.docType, id);
    return this.get(itemId, id);
  }

  /** Thumbnail generated by the client (e.g. first page of the PDF with pdf.js). */
  async setThumb(itemId: number, id: number, image: Buffer) {
    const r = this.row(itemId, id);
    let thumb: Buffer;
    try {
      thumb = await sharp(image)
        .resize({ width: 320, height: 320, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 75 })
        .toBuffer();
    } catch {
      throw new HttpError(415, 'unsupported_image', 'Thumbnail is not a valid image');
    }
    await this.files.writeDocThumb(itemId, r.file_key, thumb);
    this.sqlite.prepare(`UPDATE attachments SET has_thumb = 1 WHERE id = ?`).run(id);
    return this.get(itemId, id);
  }

  async remove(itemId: number, id: number) {
    const r = this.row(itemId, id);
    this.sqlite.prepare(`DELETE FROM attachments WHERE id = ?`).run(id);
    await this.files.removeDoc(itemId, r.file_key);
  }

  /** Types already in use, for suggestions. */
  types(): string[] {
    return (
      this.sqlite
        .prepare(
          `SELECT DISTINCT doc_type AS t FROM attachments WHERE kind = 'document' AND doc_type IS NOT NULL ORDER BY doc_type COLLATE NOCASE`,
        )
        .all() as { t: string }[]
    ).map((r) => r.t);
  }
}

async function readLimited(res: Response, max: number): Promise<Buffer> {
  if (!res.body) return Buffer.alloc(0);
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    total += chunk.length;
    if (total > max) throw new HttpError(413, 'too_large', 'File is too large');
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}
