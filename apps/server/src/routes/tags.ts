import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { tagInput } from '@open-inventory/shared';

const idParam = z.object({ id: z.coerce.number().int().positive() });

/** /api/tags — tags are created from the part form; here they're listed, renamed/merged, deleted. */
export async function tagRoutes(app: FastifyInstance) {
  const repo = () => app.items.tags;

  app.get('/', async () => repo().list());

  // Renaming to an existing name merges the two tags.
  app.put('/:id', async (req) => {
    const { id } = idParam.parse(req.params);
    const { name } = tagInput.parse(req.body);
    const affected = repo().itemIdsOf(id);
    const kept = repo().rename(id, name);
    app.items.index.reindex(affected); // tag names are searchable
    return repo().get(kept);
  });

  app.delete('/:id', async (req, reply) => {
    const { id } = idParam.parse(req.params);
    const affected = repo().itemIdsOf(id);
    repo().remove(id);
    app.items.index.reindex(affected);
    return reply.code(204).send();
  });
}
