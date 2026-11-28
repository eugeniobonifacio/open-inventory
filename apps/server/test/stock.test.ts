import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { today } from '@open-inventory/shared';
import type {
  Item,
  Movement,
  MovementList,
  SearchResult,
  StockLine,
  TreeNode,
} from '@open-inventory/shared';
import { call, makeApp, type App } from './helpers.js';

interface Snapshot {
  movement?: Movement;
  stock: number;
  lowStock: boolean;
  stockByLocation: StockLine[];
}

describe('giacenze e movimenti', () => {
  let app: App;
  let cassetto: TreeNode;
  let scatola: TreeNode;

  const item = async (body: Record<string, unknown>) =>
    createItem({
      ...(body.initialQuantity ? { initialReason: 'Giacenza iniziale' } : {}),
      ...body,
    });
  const createItem = async (body: Record<string, unknown>) =>
    (await call<Item>(app, 'POST', '/api/items', body)).body;
  const move = (id: number, body: Record<string, unknown>) =>
    call<Snapshot>(app, 'POST', `/api/items/${id}/movements`, { note: 'test', ...body });
  const names = async (qs: string) =>
    (await call<SearchResult>(app, 'GET', `/api/items?${qs}`)).body.items.map((i) => i.name);

  beforeEach(async () => {
    app = await makeApp();
    cassetto = (
      await call<TreeNode>(app, 'POST', '/api/locations/ensure-path', { path: ['Lab', 'Cassetto'] })
    ).body;
    scatola = (
      await call<TreeNode>(app, 'POST', '/api/locations/ensure-path', {
        path: ['Garage', 'Scatola'],
      })
    ).body;
  });
  afterEach(() => app.close());

  it("quantità iniziale = carico sull'ubicazione principale", async () => {
    const it = await item({ name: 'R 10k', locationId: cassetto.id, initialQuantity: 100 });
    expect(it.stock).toBe(100);
    expect(it.stockByLocation).toEqual([
      { location: { id: cassetto.id, path: ['Lab', 'Cassetto'] }, quantity: 100 },
    ]);
    const list = (await call<MovementList>(app, 'GET', `/api/items/${it.id}/movements`)).body;
    expect(list.movements).toMatchObject([{ type: 'in', delta: 100 }]);
  });

  it('carico, scarico e rettifica per ubicazione; la principale viene prima', async () => {
    const it = await item({ name: 'Filo', unit: 'm', locationId: cassetto.id });
    await move(it.id, { type: 'in', quantity: 10.5 });
    await move(it.id, { type: 'in', quantity: 3, locationId: scatola.id });
    await move(it.id, { type: 'out', quantity: 0.2 });
    const adj = await move(it.id, { type: 'adjust', quantity: 2, locationId: scatola.id });
    expect(adj.status).toBe(201);
    expect(adj.body.movement).toMatchObject({ type: 'adjust', delta: -1 });
    expect(adj.body.stock).toBe(12.3); // niente residui in virgola mobile
    expect(adj.body.stockByLocation.map((l) => [l.location?.id, l.quantity])).toEqual([
      [cassetto.id, 10.3],
      [scatola.id, 2],
    ]);
  });

  it("non si scarica più di quanto c'è in quell'ubicazione", async () => {
    const it = await item({ name: 'LED', locationId: cassetto.id, initialQuantity: 5 });
    await move(it.id, { type: 'in', quantity: 5, locationId: scatola.id });
    const res = await move(it.id, { type: 'out', quantity: 6 });
    expect(res.status).toBe(409);
    expect((await move(it.id, { type: 'out', quantity: 5 })).status).toBe(201);
  });

  it('movimenti senza effetto vengono rifiutati', async () => {
    const it = await item({ name: 'LED', initialQuantity: 5 });
    expect((await move(it.id, { type: 'adjust', quantity: 5 })).status).toBe(400);
    expect((await move(it.id, { type: 'in', quantity: 0 })).status).toBe(400);
    expect((await move(it.id, { type: 'in', quantity: -1 })).status).toBe(400);
  });

  it('senza ubicazione principale la giacenza è "senza ubicazione"', async () => {
    const it = await item({ name: 'Viti', initialQuantity: 50 });
    expect(it.stockByLocation).toEqual([{ location: null, quantity: 50 }]);
  });

  it('il motivo è obbligatorio, anche per la quantità iniziale', async () => {
    const it = await item({ name: 'LED', initialQuantity: 5 });
    expect(it.stockByLocation).toHaveLength(1);
    const list = (await call<MovementList>(app, 'GET', `/api/items/${it.id}/movements`)).body;
    expect(list.movements[0]!.note).toBe('Giacenza iniziale');

    const noReason = await call(app, 'POST', `/api/items/${it.id}/movements`, {
      type: 'in',
      quantity: 1,
    });
    expect(noReason.status).toBe(400);
    const blank = await call(app, 'POST', `/api/items/${it.id}/movements`, {
      type: 'in',
      quantity: 1,
      note: '  ',
    });
    expect(blank.status).toBe(400);
    const created = await createItem({ name: 'Senza motivo', initialQuantity: 3 });
    expect(created).toMatchObject({ error: 'validation' });
  });

  describe('modifica ed eliminazione', () => {
    const list = async (id: number) =>
      (await call<MovementList>(app, 'GET', `/api/items/${id}/movements`)).body.movements;
    const put = (id: number, mid: number, body: Record<string, unknown>) =>
      call<Snapshot>(app, 'PUT', `/api/items/${id}/movements/${mid}`, {
        note: 'corretto',
        ...body,
      });

    it('si elimina un carico duplicato', async () => {
      const it = await item({ name: 'LED', locationId: cassetto.id });
      await move(it.id, { type: 'in', quantity: 10 });
      const dup = (await move(it.id, { type: 'in', quantity: 10 })).body.movement!;
      const res = await call<Snapshot>(app, 'DELETE', `/api/items/${it.id}/movements/${dup.id}`);
      expect(res.status).toBe(200);
      expect(res.body.stock).toBe(10);
      expect(await list(it.id)).toHaveLength(1);
    });

    it('non si elimina né si riduce un carico già prelevato', async () => {
      const it = await item({ name: 'LED', locationId: cassetto.id });
      const carico = (await move(it.id, { type: 'in', quantity: 10 })).body.movement!;
      await move(it.id, { type: 'out', quantity: 8 });
      expect((await call(app, 'DELETE', `/api/items/${it.id}/movements/${carico.id}`)).status).toBe(
        409,
      );
      expect((await put(it.id, carico.id, { quantity: 5 })).status).toBe(409);
      expect((await put(it.id, carico.id, { quantity: 9 })).body.stock).toBe(1);
    });

    it('modifica quantità, ubicazione, motivo, fornitore e prezzo di un carico', async () => {
      const it = await item({ name: 'LED', locationId: cassetto.id });
      const carico = (await move(it.id, { type: 'in', quantity: 10 })).body.movement!;
      const supplier = (await call<{ id: number }>(app, 'POST', '/api/suppliers', { name: 'LCSC' }))
        .body;
      const res = await put(it.id, carico.id, {
        quantity: 12,
        locationId: scatola.id,
        note: 'ordine LCSC',
        supplierId: supplier.id,
        unitPrice: 0.05,
      });
      expect(res.body.movement).toMatchObject({
        delta: 12,
        location: { id: scatola.id },
        note: 'ordine LCSC',
        supplier: { name: 'LCSC' },
        unitPrice: 0.05,
      });
      expect(res.body.stockByLocation.map((l) => [l.location?.id, l.quantity])).toEqual([
        [scatola.id, 12],
      ]);
      // Il fornitore viene collegato al componente.
      const full = (await call<Item>(app, 'GET', `/api/items/${it.id}`)).body;
      expect(full.suppliers.map((s) => s.supplier.name)).toEqual(['LCSC']);
    });

    it('un prelievo non riceve fornitore o prezzo; un inventario cambia solo il motivo', async () => {
      const it = await item({ name: 'LED', initialQuantity: 10 });
      const out = (await move(it.id, { type: 'out', quantity: 2 })).body.movement!;
      const r1 = await put(it.id, out.id, { quantity: 3, unitPrice: 9 });
      expect(r1.body.movement).toMatchObject({ delta: -3, unitPrice: null });

      const adj = (await move(it.id, { type: 'adjust', quantity: 4 })).body.movement!;
      const r2 = await put(it.id, adj.id, { quantity: 100, note: 'inventario annuale' });
      expect(r2.body.movement).toMatchObject({ delta: adj.delta, note: 'inventario annuale' });
      expect(r2.body.stock).toBe(4);
    });

    it('il motivo resta obbligatorio', async () => {
      const it = await item({ name: 'LED', initialQuantity: 1 });
      const m = (await list(it.id))[0]!;
      const res = await call(app, 'PUT', `/api/items/${it.id}/movements/${m.id}`, { note: ' ' });
      expect(res.status).toBe(400);
    });
  });

  it('filtro sottoscorta e giacenza nei risultati', async () => {
    await item({ name: 'Ok', minStock: 5, initialQuantity: 10 });
    await item({ name: 'Basso', minStock: 5, initialQuantity: 2 });
    await item({ name: 'Senza soglia', initialQuantity: 0 });
    expect(await names('lowStock=true')).toEqual(['Basso']);
    const all = (await call<SearchResult>(app, 'GET', '/api/items')).body.items;
    expect(all.map((i) => [i.name, i.stock, i.lowStock])).toEqual([
      ['Basso', 2, true],
      ['Ok', 10, false],
      ['Senza soglia', 0, false],
    ]);
  });

  it("il filtro per ubicazione trova anche le giacenze fuori dall'ubicazione principale", async () => {
    const it = await item({ name: 'Arduino', locationId: cassetto.id });
    expect(await names(`locationId=${scatola.id}`)).toEqual([]);
    await move(it.id, { type: 'in', quantity: 1, locationId: scatola.id });
    expect(await names(`locationId=${scatola.id}`)).toEqual(['Arduino']);
    await move(it.id, { type: 'out', quantity: 1, locationId: scatola.id });
    expect(await names(`locationId=${scatola.id}`)).toEqual([]);
  });

  it('elenco generale con filtri per componente, tipo, ubicazione (sotto-livelli) e fornitore', async () => {
    const led = await item({ name: 'LED', locationId: cassetto.id });
    const res = await item({ name: 'Resistenza', locationId: scatola.id });
    const lcsc = (await call<{ id: number }>(app, 'POST', '/api/suppliers', { name: 'LCSC' })).body;
    await move(led.id, { type: 'in', quantity: 10, supplierId: lcsc.id, unitPrice: 0.1 });
    await move(res.id, { type: 'in', quantity: 50 });
    await move(led.id, { type: 'out', quantity: 3 });

    type All = { movements: { item: { name: string }; type: string }[]; total: number };
    const get = async (qs = '') => (await call<All>(app, 'GET', `/api/movements?${qs}`)).body;
    const all = await get();
    expect(all.total).toBe(3);
    expect(all.movements.map((m) => [m.item.name, m.type])).toEqual([
      ['LED', 'out'],
      ['Resistenza', 'in'],
      ['LED', 'in'],
    ]);
    expect((await get(`itemId=${led.id}`)).total).toBe(2);
    expect((await get('type=in')).total).toBe(2);
    expect((await get(`supplierId=${lcsc.id}`)).movements.map((m) => m.item.name)).toEqual(['LED']);
    // "Lab" contiene "Cassetto": il filtro include i sotto-livelli.
    expect((await get(`locationId=${cassetto.parentId}`)).total).toBe(2);
    expect((await get('limit=1&offset=1')).movements.map((m) => m.item.name)).toEqual([
      'Resistenza',
    ]);
  });

  it('data del movimento: predefinita oggi, impostabile, ordina lo storico', async () => {
    const it = await item({ name: 'LED' });
    const oggi = (await move(it.id, { type: 'in', quantity: 1 })).body.movement!;
    expect(oggi.date).toBe(today());
    await move(it.id, { type: 'in', quantity: 2, date: '2026-03-15' });
    await move(it.id, { type: 'in', quantity: 3, date: '2026-07-01' });
    const list = (await call<MovementList>(app, 'GET', `/api/items/${it.id}/movements`)).body
      .movements;
    expect(list.map((m) => m.date)).toEqual([today(), '2026-07-01', '2026-03-15'].sort().reverse());
    expect((await move(it.id, { type: 'in', quantity: 1, date: '15/03/2026' })).status).toBe(400);
    expect((await move(it.id, { type: 'in', quantity: 1, date: '2026-02-31x' })).status).toBe(400);

    // La data si corregge anche dopo.
    const res = await call<Snapshot>(app, 'PUT', `/api/items/${it.id}/movements/${oggi.id}`, {
      note: 'acquisto',
      date: '2026-01-10',
    });
    expect(res.body.movement).toMatchObject({ date: '2026-01-10', delta: 1 });
  });

  it("l'ultimo prezzo è quello dell'acquisto più recente per data, non per inserimento", async () => {
    const it = await item({ name: 'LED' });
    const lcsc = (await call<{ id: number }>(app, 'POST', '/api/suppliers', { name: 'LCSC' })).body;
    await move(it.id, {
      type: 'in',
      quantity: 10,
      supplierId: lcsc.id,
      unitPrice: 0.2,
      date: '2026-06-01',
    });
    // Inserito dopo, ma l'acquisto è più vecchio.
    await move(it.id, {
      type: 'in',
      quantity: 10,
      supplierId: lcsc.id,
      unitPrice: 0.5,
      date: '2025-12-01',
    });
    const full = (await call<Item>(app, 'GET', `/api/items/${it.id}`)).body;
    expect(full.lastPrice).toMatchObject({ unitPrice: 0.2, date: '2026-06-01' });
    expect(full.suppliers[0]!.lastPrice).toMatchObject({ unitPrice: 0.2, date: '2026-06-01' });
  });

  it('paginazione dello storico, più recente prima', async () => {
    const it = await item({ name: 'LED' });
    for (let q = 1; q <= 5; q++) await move(it.id, { type: 'in', quantity: q });
    const page = (await call<MovementList>(app, 'GET', `/api/items/${it.id}/movements?limit=2`))
      .body;
    expect(page.total).toBe(5);
    expect(page.movements.map((m) => m.delta)).toEqual([5, 4]);
  });
});
