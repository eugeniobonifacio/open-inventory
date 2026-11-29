import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import fastifyMultipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import { DOCUMENT_LIMITS, IMAGE_LIMITS, type AppConfig, type Health } from '@open-inventory/shared';
import type { Config } from './config.js';
import { openDb } from './db/index.js';
import { registerErrorHandler } from './errors.js';
import { FILES_URL_PREFIX, FileStore } from './files.js';
import { ItemsRepo } from './items-repo.js';
import { imageRoutes } from './routes/images.js';
import { documentRoutes } from './routes/documents.js';
import { projectRoutes } from './routes/projects.js';
import { dataRoutes } from './routes/data.js';
import { tagRoutes } from './routes/tags.js';
import { allMovementsRoutes, movementRoutes } from './routes/movements.js';
import { itemSupplierRoutes, supplierRoutes } from './routes/suppliers.js';
import { itemRoutes } from './routes/items.js';
import { treeRoutes } from './routes/trees.js';

declare const __APP_VERSION__: string | undefined;
const version = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';

export interface AppOptions {
  config: Config;
  /** DB path; defaults to `<dataDir>/inventory.db`. */
  dbFile?: string;
  logger?: boolean;
}

export async function buildApp({ config, dbFile, logger = false }: AppOptions) {
  const app = Fastify({ logger });
  const db = openDb(dbFile ?? path.join(config.dataDir, 'inventory.db'));
  const files = new FileStore(path.join(config.dataDir, 'files'));
  fs.mkdirSync(files.root, { recursive: true });
  const items = new ItemsRepo(db.$client, files);
  items.index.rebuildIfStale();

  app.decorate('db', db);
  app.decorate('items', items);
  app.addHook('onClose', () => db.$client.close());
  registerErrorHandler(app);

  await app.register(fastifyMultipart, {
    limits: {
      fileSize: Math.max(IMAGE_LIMITS.maxBytes, DOCUMENT_LIMITS.maxBytes),
      files: IMAGE_LIMITS.maxFilesPerUpload,
    },
    throwFileSizeLimit: false, // handled in the route with a readable 413 error
  });

  // Uploaded files: names contain a uuid and never change → "immutable" cache.
  await app.register(fastifyStatic, {
    root: files.root,
    prefix: `${FILES_URL_PREFIX}/`,
    decorateReply: false,
    index: false,
    maxAge: '365d',
    immutable: true,
  });

  await app.register(
    async (api) => {
      api.get('/health', async (): Promise<Health> => ({ status: 'ok', version }));
      await api.register(itemRoutes, { prefix: '/items' });
      await api.register(imageRoutes, { prefix: '/items' });
      await api.register(documentRoutes, { prefix: '/items' });
      await api.register(movementRoutes, { prefix: '/items' });
      await api.register(itemSupplierRoutes, { prefix: '/items' });
      await api.register(supplierRoutes, { prefix: '/suppliers' });
      await api.register(allMovementsRoutes, { prefix: '/movements' });
      await api.register(projectRoutes, { prefix: '/projects' });
      await api.register(dataRoutes, { filesRoot: files.root });
      await api.register(tagRoutes, { prefix: '/tags' });
      api.get('/config', async (): Promise<AppConfig> => ({ currency: config.currency }));
      await api.register(treeRoutes, { prefix: '/categories', kind: 'categories' });
      await api.register(treeRoutes, { prefix: '/locations', kind: 'locations' });
      api.setNotFoundHandler((_req, reply) =>
        reply.code(404).send({ error: 'not_found', message: 'Not found' }),
      );
    },
    { prefix: '/api' },
  );

  // Built web app (production): static files + SPA fallback to index.html.
  if (config.webDir && fs.existsSync(config.webDir)) {
    await app.register(fastifyStatic, {
      root: config.webDir,
      wildcard: false,
      // /assets/* have the hash in their name: immutable. index.html, sw.js and the manifest are always revalidated.
      setHeaders: (res, filePath) => {
        res.header(
          'cache-control',
          filePath.includes(`${path.sep}assets${path.sep}`)
            ? 'public, max-age=31536000, immutable'
            : 'no-cache',
        );
      },
    });
    app.setNotFoundHandler((req, reply) => {
      if (req.method === 'GET' && !req.url.startsWith(`${FILES_URL_PREFIX}/`)) {
        return reply.sendFile('index.html');
      }
      return reply.code(404).send({ error: 'not_found', message: 'Not found' });
    });
  }

  return app;
}

declare module 'fastify' {
  interface FastifyInstance {
    db: ReturnType<typeof openDb>;
    items: ItemsRepo;
  }
}
