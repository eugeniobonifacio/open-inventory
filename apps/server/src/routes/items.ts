import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { itemCreateInput, itemInput, searchQuery } from '@open-inventory/shared';

const idParam = z.object({ id: z.coerce.number().int().positive() });

export async function itemRoutes(app: FastifyInstance) {
  app.get('/', async (req) => app.items.search(searchQuery.parse(req.query)));

  app.get('/suggestions', async () => ({
    parameterKeys: app.items.parameterKeys(),
    units: app.items.units(),
  }));

  app.get('/:id', async (req) => app.items.get(idParam.parse(req.params).id));

  app.post('/', async (req, reply) => {
    const { initialQuantity, initialReason, ...data } = itemCreateInput.parse(req.body);
    const id = app.items.create(data, initialQuantity, initialReason);
    return reply.code(201).send(app.items.get(id));
  });

  app.put('/:id', async (req) => {
    const { id } = idParam.parse(req.params);
    app.items.update(id, itemInput.parse(req.body));
    return app.items.get(id);
  });

  app.delete('/:id', async (req, reply) => {
    await app.items.remove(idParam.parse(req.params).id);
    return reply.code(204).send();
  });
}
