import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  bomLineInput,
  bomLineUpdateInput,
  consumeInput,
  projectInput,
} from '@open-inventory/shared';

const idParam = z.object({ id: z.coerce.number().int().positive() });
const lineParam = idParam.extend({ lineId: z.coerce.number().int().positive() });
const planQuery = z.object({ builds: z.coerce.number().int().positive().max(10000).default(1) });

/** /api/projects */
export async function projectRoutes(app: FastifyInstance) {
  const repo = () => app.items.projects;

  app.get('/', async () => repo().list());
  app.get('/:id', async (req) => repo().get(idParam.parse(req.params).id));

  app.post('/', async (req, reply) => {
    const id = repo().create(projectInput.parse(req.body));
    return reply.code(201).send(repo().get(id));
  });

  app.put('/:id', async (req) => {
    const { id } = idParam.parse(req.params);
    repo().update(id, projectInput.parse(req.body));
    return repo().get(id);
  });

  app.delete('/:id', async (req, reply) => {
    repo().remove(idParam.parse(req.params).id);
    return reply.code(204).send();
  });

  app.post('/:id/lines', async (req, reply) => {
    const { id } = idParam.parse(req.params);
    repo().addLine(id, bomLineInput.parse(req.body));
    return reply.code(201).send(repo().get(id));
  });

  app.put('/:id/lines/:lineId', async (req) => {
    const { id, lineId } = lineParam.parse(req.params);
    repo().updateLine(id, lineId, bomLineUpdateInput.parse(req.body));
    return repo().get(id);
  });

  app.delete('/:id/lines/:lineId', async (req) => {
    const { id, lineId } = lineParam.parse(req.params);
    repo().removeLine(id, lineId);
    return repo().get(id);
  });

  app.get('/:id/plan', async (req) => {
    const { id } = idParam.parse(req.params);
    return repo().plan(id, planQuery.parse(req.query).builds);
  });

  app.post('/:id/consume', async (req) => {
    const { id } = idParam.parse(req.params);
    const res = repo().consume(id, consumeInput.parse(req.body));
    return { ...res, project: repo().get(id) };
  });
}
