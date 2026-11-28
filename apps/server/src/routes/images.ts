import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { reorderInput, type ItemImage } from '@open-inventory/shared';
import { HttpError } from '../errors.js';

const itemParam = z.object({ id: z.coerce.number().int().positive() });
const imageParam = itemParam.extend({ imageId: z.coerce.number().int().positive() });
const uploadQuery = z.object({ cover: z.enum(['true', 'false']).default('false') });

/** /api/items/:id/images */
export async function imageRoutes(app: FastifyInstance) {
  app.get('/:id/images', async (req) => {
    const { id } = itemParam.parse(req.params);
    app.items.assertExists(id);
    return app.items.images.list(id);
  });

  // multipart/form-data, uno o più campi file. ?cover=true mette le nuove foto in testa.
  app.post('/:id/images', async (req, reply) => {
    const { id } = itemParam.parse(req.params);
    const asCover = uploadQuery.parse(req.query).cover === 'true';
    app.items.assertExists(id);
    if (!req.isMultipart())
      throw new HttpError(415, 'multipart_required', 'Expected multipart/form-data');

    const added: ItemImage[] = [];
    for await (const part of req.files()) {
      const buf = await part.toBuffer();
      if (part.file.truncated) throw new HttpError(413, 'too_large', 'Image is too large');
      added.push(await app.items.images.add(id, buf, part.filename || null));
    }
    if (added.length === 0) throw new HttpError(400, 'no_files', 'No files uploaded');
    if (asCover) {
      // Le nuove foto vanno in testa, nell'ordine in cui sono state caricate.
      const addedIds = added.map((a) => a.id);
      const rest = app.items.images.list(id).filter((i) => !addedIds.includes(i.id));
      app.items.images.reorder(id, [...addedIds, ...rest.map((i) => i.id)]);
    }
    return reply.code(201).send(app.items.images.list(id));
  });

  app.put('/:id/images/order', async (req) => {
    const { id } = itemParam.parse(req.params);
    app.items.assertExists(id);
    return app.items.images.reorder(id, reorderInput.parse(req.body).ids);
  });

  // Sostituisce una foto (multipart, un file): usato dall'editor di ritaglio/rotazione.
  app.put('/:id/images/:imageId', async (req) => {
    const { id, imageId } = imageParam.parse(req.params);
    if (!req.isMultipart())
      throw new HttpError(415, 'multipart_required', 'Expected multipart/form-data');
    const part = await req.file();
    if (!part) throw new HttpError(400, 'no_files', 'No file uploaded');
    const buf = await part.toBuffer();
    if (part.file.truncated) throw new HttpError(413, 'too_large', 'Image is too large');
    return app.items.images.replace(id, imageId, buf);
  });

  app.delete('/:id/images/:imageId', async (req, reply) => {
    const { id, imageId } = imageParam.parse(req.params);
    await app.items.images.remove(id, imageId);
    return reply.code(204).send();
  });
}
