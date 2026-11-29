import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Item, SearchResult, TreeNode } from '@open-inventory/shared';
import { call, makeApp, type App } from './helpers.js';

describe('/api/items', () => {
  let app: App;
  beforeEach(async () => (app = await makeApp()));
  afterEach(() => app.close());

  it('full CRUD with default values', async () => {
    const created = await call<Item>(app, 'POST', '/api/items', {
      name: 'Regolatore LM317',
      sku: 'LM317T',
      parameters: { package: 'TO-220' },
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ unit: 'pz', minStock: 0, description: null });

    const id = created.body.id;
    const updated = await call<Item>(app, 'PUT', `/api/items/${id}`, {
      name: 'Regolatore LM317',
      sku: '',
      unit: 'pz',
      minStock: 5,
    });
    expect(updated.body).toMatchObject({ sku: null, minStock: 5, parameters: {} });

    expect((await call(app, 'DELETE', `/api/items/${id}`)).status).toBe(204);
    expect((await call(app, 'GET', `/api/items/${id}`)).status).toBe(404);
  });

  it('validates input, unique code and references', async () => {
    expect((await call(app, 'POST', '/api/items', { name: '' })).status).toBe(400);
    await call(app, 'POST', '/api/items', { name: 'A', sku: 'X1' });
    expect((await call(app, 'POST', '/api/items', { name: 'B', sku: 'X1' })).status).toBe(409);
    expect((await call(app, 'POST', '/api/items', { name: 'C', categoryId: 999 })).status).toBe(
      404,
    );
  });
});

describe('search', () => {
  let app: App;
  let cassetto: TreeNode;
  let armadio: TreeNode;
  let passivi: TreeNode;

  const search = async (qs: string) =>
    (await call<SearchResult>(app, 'GET', `/api/items?${qs}`)).body.items.map((i) => i.name);

  beforeEach(async () => {
    app = await makeApp();
    cassetto = (
      await call<TreeNode>(app, 'POST', '/api/locations/ensure-path', {
        path: ['Laboratorio', 'Armadio', 'Cassetto 3'],
      })
    ).body;
    armadio = (await call<TreeNode>(app, 'GET', `/api/locations/${cassetto.parentId}`)).body;
    passivi = (
      await call<TreeNode>(app, 'POST', '/api/categories/ensure-path', {
        path: ['Passivi', 'Resistenze'],
      })
    ).body;
    await call(app, 'POST', '/api/items', {
      name: 'Resistenza 10k',
      sku: 'CF14-10K',
      categoryId: passivi.id,
      locationId: cassetto.id,
      parameters: { valore: '10kΩ', package: 'THT' },
    });
    await call(app, 'POST', '/api/items', {
      name: 'Regolatore LM317',
      sku: 'LM317T',
      description: 'Regolatore di tensione regolabile, 1,5 A',
      parameters: { package: 'TO-220' },
    });
    await call(app, 'POST', '/api/items', { name: 'Saldatore elettrico', notes: 'Punta più fine' });
  });
  afterEach(() => app.close());

  it('without text lists everything alphabetically', async () => {
    expect(await search('')).toEqual(['Regolatore LM317', 'Resistenza 10k', 'Saldatore elettrico']);
  });

  it('prefix match, multiple words ANDed', async () => {
    expect(await search('q=resi')).toEqual(['Resistenza 10k']);
    expect(await search('q=regol%20tensione')).toEqual(['Regolatore LM317']);
    expect(await search('q=regol%20saldatore')).toEqual([]);
  });

  it('ignores accents in both directions', async () => {
    expect(await search('q=piu')).toEqual(['Saldatore elettrico']);
    expect(await search(`q=${encodeURIComponent('elèttrico')}`)).toEqual(['Saldatore elettrico']);
  });

  it('finds by code (also substring), parameter, category and location', async () => {
    expect(await search('q=317')).toEqual(['Regolatore LM317']);
    expect(await search('q=TO-220')).toEqual(['Regolatore LM317']);
    expect(await search('q=passivi')).toEqual(['Resistenza 10k']);
    expect(await search('q=armadio')).toEqual(['Resistenza 10k']);
  });

  it('filters include sub-levels', async () => {
    expect(await search(`locationId=${armadio.id}`)).toEqual(['Resistenza 10k']);
    const root = (await call<TreeNode[]>(app, 'GET', '/api/categories')).body.find(
      (n) => n.name === 'Passivi',
    )!;
    expect(await search(`categoryId=${root.id}`)).toEqual(['Resistenza 10k']);
  });

  it('renaming a location updates the search', async () => {
    await call(app, 'PUT', `/api/locations/${armadio.id}`, {
      name: 'Scaffale',
      parentId: armadio.parentId,
    });
    expect(await search('q=armadio')).toEqual([]);
    expect(await search('q=scaffale')).toEqual(['Resistenza 10k']);
  });

  it('special characters do not break the query', async () => {
    for (const q of ['"', 'a"b', '*', 'NOT', '(x', '%', '_']) {
      const res = await call(app, 'GET', `/api/items?q=${encodeURIComponent(q)}`);
      expect(res.status).toBe(200);
    }
  });

  it('exact code match comes first', async () => {
    await call(app, 'POST', '/api/items', { name: 'Adattatore', description: 'per LM317T' });
    expect((await search('q=LM317T'))[0]).toBe('Regolatore LM317');
  });
});
