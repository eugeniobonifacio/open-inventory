import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Item, MovementWithItemList, SearchResult } from '@open-inventory/shared';
import { call, makeApp, type App } from './helpers.js';

const N = 260; // more than the API's per-request limit (200)

describe('offset pagination', () => {
  let app: App;

  beforeAll(async () => {
    app = await makeApp();
    for (let i = 0; i < N; i++) {
      const it = (
        await call<Item>(app, 'POST', '/api/items', { name: `Part ${String(i).padStart(3, '0')}` })
      ).body;
      await call(app, 'POST', `/api/items/${it.id}/movements`, {
        type: 'in',
        quantity: 1,
        note: 'seed',
      });
    }
  });
  afterAll(() => app.close());

  it('pages through the whole catalog, 50 at a time, without gaps or repeats', async () => {
    const names: string[] = [];
    for (let offset = 0; ; offset += 50) {
      const page = (await call<SearchResult>(app, 'GET', `/api/items?limit=50&offset=${offset}`))
        .body;
      expect(page.total).toBe(N);
      names.push(...page.items.map((i) => i.name));
      if (page.items.length < 50) break;
    }
    expect(names).toHaveLength(N);
    expect(new Set(names).size).toBe(N);
    expect(names[0]).toBe('Part 000');
    expect(names.at(-1)).toBe('Part 259');
  });

  it('pages through all movements the same way', async () => {
    const ids: number[] = [];
    for (let offset = 0; ; offset += 50) {
      const page = (
        await call<MovementWithItemList>(app, 'GET', `/api/movements?limit=50&offset=${offset}`)
      ).body;
      ids.push(...page.movements.map((m) => m.id));
      if (page.movements.length < 50) break;
    }
    expect(new Set(ids).size).toBe(N);
  });

  it('still rejects a single request above the limit', async () => {
    expect((await call(app, 'GET', '/api/items?limit=250')).status).toBe(400);
  });
});
