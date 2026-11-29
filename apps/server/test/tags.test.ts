import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Item, SearchResult, Tag, TreeNode } from '@open-inventory/shared';
import { call, makeApp, type App } from './helpers.js';

describe('tags', () => {
  let app: App;
  let passives: TreeNode;
  let ics: TreeNode;

  const create = async (body: Record<string, unknown>) =>
    (await call<Item>(app, 'POST', '/api/items', body)).body;
  const names = async (qs: string) =>
    (await call<SearchResult>(app, 'GET', `/api/items?${qs}`)).body.items.map((i) => i.name);
  const tags = async () => (await call<Tag[]>(app, 'GET', '/api/tags')).body;
  const tagId = async (name: string) =>
    (await tags()).find((t) => t.name.toLowerCase() === name.toLowerCase())!.id;

  beforeEach(async () => {
    app = await makeApp();
    passives = (await call<TreeNode>(app, 'POST', '/api/categories', { name: 'Passives' })).body;
    ics = (await call<TreeNode>(app, 'POST', '/api/categories', { name: 'ICs' })).body;
    await create({ name: 'Resistor 10k 0805', categoryId: passives.id, tags: ['SMD', '0805'] });
    await create({ name: 'Resistor 10k THT', categoryId: passives.id, tags: ['THT'] });
    await create({ name: 'LM1117 3.3V', categoryId: ics.id, tags: ['smd', '3.3V'] });
  });
  afterEach(() => app.close());

  it('tags are created on the fly, case-insensitive, sorted, with counts', async () => {
    expect((await tags()).map((t) => [t.name, t.itemCount])).toEqual([
      ['0805', 1],
      ['3.3V', 1],
      ['SMD', 2], // "smd" reused the existing "SMD"
      ['THT', 1],
    ]);
    const item = (await call<SearchResult>(app, 'GET', '/api/items?q=LM1117')).body.items[0]!;
    expect(item.tags.map((t) => t.name)).toEqual(['3.3V', 'SMD']);
  });

  it('filters across categories; several tags must all match', async () => {
    const smd = await tagId('smd');
    expect(await names(`tagIds=${smd}`)).toEqual(['LM1117 3.3V', 'Resistor 10k 0805']);
    expect(await names(`tagIds=${smd},${await tagId('0805')}`)).toEqual(['Resistor 10k 0805']);
    expect(await names(`tagIds=${smd}&categoryId=${passives.id}`)).toEqual(['Resistor 10k 0805']);
  });

  it('tag names are searchable as text', async () => {
    expect(await names('q=tht')).toEqual(['Resistor 10k THT']);
  });

  it('editing a part replaces its tags; unused tags disappear', async () => {
    const tht = (await call<SearchResult>(app, 'GET', '/api/items?q=THT')).body.items[0]!;
    const full = (await call<Item>(app, 'GET', `/api/items/${tht.id}`)).body;
    await call(app, 'PUT', `/api/items/${tht.id}`, {
      name: full.name,
      categoryId: passives.id,
      tags: ['through-hole'],
    });
    expect((await tags()).map((t) => t.name)).toEqual(['0805', '3.3V', 'SMD', 'through-hole']);
    await call(app, 'DELETE', `/api/items/${tht.id}`);
    expect((await tags()).map((t) => t.name)).not.toContain('through-hole');
  });

  it('renaming to an existing name merges the tags', async () => {
    const res = await call<Tag>(app, 'PUT', `/api/tags/${await tagId('3.3V')}`, { name: 'smd' });
    expect(res.body).toMatchObject({ name: 'SMD', itemCount: 2 });
    expect((await tags()).map((t) => t.name)).toEqual(['0805', 'SMD', 'THT']);
    // Plain rename updates the search.
    await call(app, 'PUT', `/api/tags/${await tagId('THT')}`, { name: 'through-hole' });
    expect(await names('q=through')).toEqual(['Resistor 10k THT']);
  });

  it('deleting a tag removes it from every part', async () => {
    expect((await call(app, 'DELETE', `/api/tags/${await tagId('SMD')}`)).status).toBe(204);
    expect(await names('q=smd')).toEqual([]);
    const item = (await call<SearchResult>(app, 'GET', '/api/items?q=LM1117')).body.items[0]!;
    expect(item.tags.map((t) => t.name)).toEqual(['3.3V']);
  });

  it('validates tag names', async () => {
    expect((await call(app, 'POST', '/api/items', { name: 'X', tags: ['a,b'] })).status).toBe(400);
    expect((await call(app, 'POST', '/api/items', { name: 'X', tags: [' '] })).status).toBe(400);
  });
});
