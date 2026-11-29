import type { FastifyInstance } from 'fastify';
import { createBackup, itemsCsv } from '../export.js';

const stamp = () => new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');

/** /api/backup and /api/export: outgoing data. */
export async function dataRoutes(app: FastifyInstance, { filesRoot }: { filesRoot: string }) {
  app.get('/backup', async (_req, reply) => {
    const zip = await createBackup(app.db.$client, filesRoot);
    return reply
      .header('content-type', 'application/zip')
      .header('content-disposition', `attachment; filename="open-inventory-backup-${stamp()}.zip"`)
      .header('cache-control', 'no-store')
      .send(zip);
  });

  app.get('/export/items.csv', async (_req, reply) =>
    reply
      .header('content-type', 'text/csv; charset=utf-8')
      .header('content-disposition', `attachment; filename="open-inventory-items-${stamp()}.csv"`)
      .header('cache-control', 'no-store')
      .send(itemsCsv(app.items)),
  );
}
