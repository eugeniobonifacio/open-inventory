import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { movementInput, movementsQuery, movementUpdateInput } from '@open-inventory/shared';

const itemParam = z.object({ id: z.coerce.number().int().positive() });
const movementParam = itemParam.extend({ movementId: z.coerce.number().int().positive() });
const page = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

/**
 * /api/items/:id/movements — la risposta include la giacenza aggiornata.
 * Modifica ed eliminazione solo dalla Gestione; mai giacenze negative.
 */
export async function movementRoutes(app: FastifyInstance) {
  const snapshot = (id: number) => {
    const item = app.items.get(id);
    return { stock: item.stock, lowStock: item.lowStock, stockByLocation: item.stockByLocation };
  };

  app.get('/:id/movements', async (req) => {
    const { id } = itemParam.parse(req.params);
    const { limit, offset } = page.parse(req.query);
    return app.items.stock.list(id, limit, offset);
  });

  app.post('/:id/movements', async (req, reply) => {
    const { id } = itemParam.parse(req.params);
    const input = movementInput.parse(req.body);
    const movement = app.items.addMovement(id, input);
    return reply.code(201).send({ movement, ...snapshot(id) });
  });

  app.put('/:id/movements/:movementId', async (req) => {
    const { id, movementId } = movementParam.parse(req.params);
    const movement = app.items.updateMovement(id, movementId, movementUpdateInput.parse(req.body));
    return { movement, ...snapshot(id) };
  });

  app.delete('/:id/movements/:movementId', async (req) => {
    const { id, movementId } = movementParam.parse(req.params);
    app.items.stock.remove(id, movementId);
    return snapshot(id);
  });
}

/** /api/movements — elenco generale (sola lettura; le modifiche passano dal componente). */
export async function allMovementsRoutes(app: FastifyInstance) {
  app.get('/', async (req) => {
    const { locationId, ...q } = movementsQuery.parse(req.query);
    const locationIds = locationId ? app.items.locations.subtreeIds(locationId) : undefined;
    return app.items.stock.listAll({ ...q, locationIds });
  });
}
