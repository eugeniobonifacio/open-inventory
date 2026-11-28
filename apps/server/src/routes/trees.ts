import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ensurePathInput, treeNodeInput, type TreeKind } from '@open-inventory/shared';

const idParam = z.object({ id: z.coerce.number().int().positive() });

/** Rotte identiche per /categories e /locations. */
export async function treeRoutes(app: FastifyInstance, { kind }: { kind: TreeKind }) {
  const repo = () => (kind === 'categories' ? app.items.categories : app.items.locations);

  app.get('/', async () => repo().list());

  app.get('/:id', async (req) => repo().get(idParam.parse(req.params).id));

  app.post('/', async (req, reply) => {
    const id = repo().create(treeNodeInput.parse(req.body));
    return reply.code(201).send(repo().get(id));
  });

  app.post('/ensure-path', async (req) => {
    const { path } = ensurePathInput.parse(req.body);
    return repo().get(repo().ensurePath(path));
  });

  app.put('/:id', async (req) => {
    const { id } = idParam.parse(req.params);
    const input = treeNodeInput.parse(req.body);
    const affected = repo().itemIdsInSubtree(id);
    repo().update(id, input);
    app.items.index.reindex(affected); // i percorsi fanno parte del testo cercabile
    return repo().get(id);
  });

  app.delete('/:id', async (req, reply) => {
    const { id } = idParam.parse(req.params);
    const affected = repo().itemIdsInSubtree(id);
    repo().remove(id);
    app.items.index.reindex(affected);
    return reply.code(204).send();
  });
}
