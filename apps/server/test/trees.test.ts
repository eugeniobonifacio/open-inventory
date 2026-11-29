import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { TreeNode } from '@open-inventory/shared';
import { call, makeApp, type App } from './helpers.js';

describe.each(['categories', 'locations'] as const)('/api/%s', (kind) => {
  let app: App;
  beforeEach(async () => (app = await makeApp()));
  afterEach(() => app.close());
  const url = `/api/${kind}`;

  it('creates a hierarchy and returns the paths', async () => {
    const root = await call<TreeNode>(app, 'POST', url, { name: 'Laboratorio' });
    expect(root.status).toBe(201);
    const child = await call<TreeNode>(app, 'POST', url, {
      name: 'Armadio',
      parentId: root.body.id,
    });
    expect(child.body.path).toEqual(['Laboratorio', 'Armadio']);
    const list = await call<TreeNode[]>(app, 'GET', url);
    expect(list.body.map((n) => n.path.join('/'))).toEqual(['Laboratorio', 'Laboratorio/Armadio']);
  });

  it('unique names among siblings, case-insensitive', async () => {
    await call(app, 'POST', url, { name: 'Armadio' });
    const dup = await call(app, 'POST', url, { name: 'armadio' });
    expect(dup.status).toBe(409);
  });

  it('ensure-path reuses existing levels and creates missing ones', async () => {
    const a = await call<TreeNode>(app, 'POST', `${url}/ensure-path`, {
      path: ['Armadio', 'Cassetto 3'],
    });
    const b = await call<TreeNode>(app, 'POST', `${url}/ensure-path`, {
      path: ['armadio', 'Cassetto 4'],
    });
    expect(a.body.path).toEqual(['Armadio', 'Cassetto 3']);
    expect(b.body.path).toEqual(['Armadio', 'Cassetto 4']);
    expect((await call<TreeNode[]>(app, 'GET', url)).body).toHaveLength(3);
  });

  it('prevents cycles', async () => {
    const a = await call<TreeNode>(app, 'POST', url, { name: 'A' });
    const b = await call<TreeNode>(app, 'POST', url, { name: 'B', parentId: a.body.id });
    const res = await call(app, 'PUT', `${url}/${a.body.id}`, { name: 'A', parentId: b.body.id });
    expect(res.status).toBe(409);
  });

  it('does not delete a node with children; deleting a leaf keeps its parts', async () => {
    const a = await call<TreeNode>(app, 'POST', url, { name: 'A' });
    const b = await call<TreeNode>(app, 'POST', url, { name: 'B', parentId: a.body.id });
    const fk = kind === 'categories' ? 'categoryId' : 'locationId';
    const item = await call<{ id: number }>(app, 'POST', '/api/items', {
      name: 'X',
      [fk]: b.body.id,
    });
    expect((await call(app, 'DELETE', `${url}/${a.body.id}`)).status).toBe(409);
    expect((await call(app, 'DELETE', `${url}/${b.body.id}`)).status).toBe(204);
    const after = await call<Record<string, unknown>>(app, 'GET', `/api/items/${item.body.id}`);
    expect(after.body[kind === 'categories' ? 'category' : 'location']).toBeNull();
  });
});
