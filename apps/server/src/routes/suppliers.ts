import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { itemSupplierInput, supplierInput } from '@open-inventory/shared';

const idParam = z.object({ id: z.coerce.number().int().positive() });
const linkParam = idParam.extend({ linkId: z.coerce.number().int().positive() });

/** /api/suppliers */
export async function supplierRoutes(app: FastifyInstance) {
  const repo = () => app.items.suppliers;

  app.get('/', async () => repo().list());
  app.get('/:id', async (req) => repo().get(idParam.parse(req.params).id));

  app.post('/', async (req, reply) => {
    const id = repo().create(supplierInput.parse(req.body));
    return reply.code(201).send(repo().get(id));
  });

  app.put('/:id', async (req) => {
    const { id } = idParam.parse(req.params);
    repo().update(id, supplierInput.parse(req.body));
    app.items.index.reindex(repo().itemIdsOf(id)); // il nome del fornitore è cercabile
    return repo().get(id);
  });

  app.delete('/:id', async (req, reply) => {
    repo().remove(idParam.parse(req.params).id);
    return reply.code(204).send();
  });
}

/** /api/items/:id/suppliers — il componente presso i suoi fornitori. */
export async function itemSupplierRoutes(app: FastifyInstance) {
  const repo = () => app.items.suppliers;

  app.post('/:id/suppliers', async (req, reply) => {
    const { id } = idParam.parse(req.params);
    app.items.assertExists(id);
    const linkId = repo().addLink(id, itemSupplierInput.parse(req.body));
    app.items.index.reindex([id]);
    return reply.code(201).send(repo().link(id, linkId));
  });

  app.put('/:id/suppliers/:linkId', async (req) => {
    const { id, linkId } = linkParam.parse(req.params);
    repo().updateLink(id, linkId, itemSupplierInput.parse(req.body));
    app.items.index.reindex([id]);
    return repo().link(id, linkId);
  });

  app.delete('/:id/suppliers/:linkId', async (req, reply) => {
    const { id, linkId } = linkParam.parse(req.params);
    repo().removeLink(id, linkId);
    app.items.index.reindex([id]);
    return reply.code(204).send();
  });
}
