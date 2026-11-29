import fs from 'node:fs';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { documentFromUrlInput, documentUpdateInput } from '@open-inventory/shared';
import { INLINE_TYPES } from '../documents.js';
import { HttpError } from '../errors.js';

const itemParam = z.object({ id: z.coerce.number().int().positive() });
const docParam = itemParam.extend({ docId: z.coerce.number().int().positive() });
const fieldValue = (v: unknown) =>
  v && typeof v === 'object' && 'value' in v && typeof v.value === 'string' ? v.value : null;

/** Name for Content-Disposition: ASCII fallback + UTF-8 form (RFC 6266). */
const disposition = (kind: 'inline' | 'attachment', name: string | null) => {
  if (!name) return kind;
  const ascii = name.replace(/[^\x20-\x7e]|["\\]/g, '_');
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
};

/** /api/items/:id/documents */
export async function documentRoutes(app: FastifyInstance) {
  const repo = () => app.items.documents;

  app.get('/documents/types', async () => repo().types());

  // multipart: file field + optional title, docType fields
  app.post('/:id/documents', async (req, reply) => {
    const { id } = itemParam.parse(req.params);
    app.items.assertExists(id);
    if (!req.isMultipart())
      throw new HttpError(415, 'multipart_required', 'Expected multipart/form-data');
    const part = await req.file();
    if (!part) throw new HttpError(400, 'no_files', 'No file uploaded');
    const data = await part.toBuffer();
    if (part.file.truncated) throw new HttpError(413, 'too_large', 'File is too large');
    const meta = documentUpdateInput.parse({
      title: fieldValue(part.fields.title),
      docType: fieldValue(part.fields.docType),
    });
    const doc = await repo().add(id, data, { fileName: part.filename || null, ...meta });
    return reply.code(201).send(doc);
  });

  app.post('/:id/documents/from-url', async (req, reply) => {
    const { id } = itemParam.parse(req.params);
    app.items.assertExists(id);
    const doc = await repo().addFromUrl(id, documentFromUrlInput.parse(req.body));
    return reply.code(201).send(doc);
  });

  app.put('/:id/documents/:docId', async (req) => {
    const { id, docId } = docParam.parse(req.params);
    return repo().update(id, docId, documentUpdateInput.parse(req.body));
  });

  app.put('/:id/documents/:docId/thumbnail', async (req) => {
    const { id, docId } = docParam.parse(req.params);
    if (!req.isMultipart())
      throw new HttpError(415, 'multipart_required', 'Expected multipart/form-data');
    const part = await req.file();
    if (!part) throw new HttpError(400, 'no_files', 'No file uploaded');
    return repo().setThumb(id, docId, await part.toBuffer());
  });

  app.delete('/:id/documents/:docId', async (req, reply) => {
    const { id, docId } = docParam.parse(req.params);
    await repo().remove(id, docId);
    return reply.code(204).send();
  });

  /**
   * The file. PDFs and images (detected from the content) open in the browser; everything else
   * downloads as a binary, so an HTML/SVG uploaded as a "document" is never executed.
   */
  app.get('/:id/documents/:docId/file', async (req, reply) => {
    const { id, docId } = docParam.parse(req.params);
    const download = (req.query as { download?: string }).download !== undefined;
    const f = repo().file(id, docId);
    const inline = INLINE_TYPES.has(f.mime) && !download;
    return reply
      .header('content-type', inline ? f.mime : 'application/octet-stream')
      .header('content-disposition', disposition(inline ? 'inline' : 'attachment', f.name))
      .header('x-content-type-options', 'nosniff')
      .header('cache-control', 'private, max-age=86400')
      .send(fs.createReadStream(f.path));
  });
}
