import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';

describe('health', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeAll(async () => {
    app = await buildApp({ config: loadConfig({}), dbFile: ':memory:' });
  });
  afterAll(() => app.close());

  it('answers ok and the DB is migrated', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: 'ok' });
    const tables = app.db.$client
      .prepare(
        "select name from sqlite_master where type='table' and name in ('items','categories','locations')",
      )
      .all();
    expect(tables).toHaveLength(3);
  });

  it('JSON 404 for unknown API routes', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/nope' });
    expect(res.statusCode).toBe(404);
  });
});
