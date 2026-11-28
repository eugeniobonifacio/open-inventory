import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type {
  AppConfig,
  Item,
  ItemSupplier,
  MovementList,
  SearchResult,
  Supplier,
} from '@open-inventory/shared';
import { call, makeApp, type App } from './helpers.js';

describe('fornitori e prezzi', () => {
  let app: App;
  let lcsc: Supplier;
  let mouser: Supplier;
  let itemId: number;

  const getItem = async () => (await call<Item>(app, 'GET', `/api/items/${itemId}`)).body;
  const names = async (q: string) =>
    (await call<SearchResult>(app, 'GET', `/api/items?q=${encodeURIComponent(q)}`)).body.items.map(
      (i) => i.name,
    );
  const stockIn = (body: Record<string, unknown>) =>
    call(app, 'POST', `/api/items/${itemId}/movements`, {
      type: 'in',
      quantity: 10,
      note: 'ordine',
      ...body,
    });

  beforeEach(async () => {
    app = await makeApp();
    lcsc = (
      await call<Supplier>(app, 'POST', '/api/suppliers', {
        name: 'LCSC',
        website: 'https://www.lcsc.com',
      })
    ).body;
    mouser = (await call<Supplier>(app, 'POST', '/api/suppliers', { name: 'Mouser' })).body;
    itemId = (await call<Item>(app, 'POST', '/api/items', { name: 'Regolatore AMS1117' })).body.id;
  });
  afterEach(() => app.close());

  it('anagrafica: nomi unici, URL validi, ordinati per nome', async () => {
    expect((await call(app, 'POST', '/api/suppliers', { name: 'lcsc' })).status).toBe(409);
    expect(
      (await call(app, 'POST', '/api/suppliers', { name: 'X', website: 'lcsc.com' })).status,
    ).toBe(400);
    const list = (await call<Supplier[]>(app, 'GET', '/api/suppliers')).body;
    expect(list.map((s) => s.name)).toEqual(['LCSC', 'Mouser']);
  });

  it('collegamento con codice e link; cercabile per codice, anche parziale, e per fornitore', async () => {
    const link = await call<ItemSupplier>(app, 'POST', `/api/items/${itemId}/suppliers`, {
      supplierId: lcsc.id,
      supplierSku: 'C6186',
      url: 'https://www.lcsc.com/product-detail/C6186.html',
    });
    expect(link.status).toBe(201);
    expect(link.body).toMatchObject({
      supplier: { name: 'LCSC' },
      supplierSku: 'C6186',
      lastPrice: null,
    });
    expect(await names('C6186')).toEqual(['Regolatore AMS1117']);
    expect(await names('6186')).toEqual(['Regolatore AMS1117']);
    expect(await names('lcsc')).toEqual(['Regolatore AMS1117']);

    // Un solo collegamento per fornitore.
    const dup = await call(app, 'POST', `/api/items/${itemId}/suppliers`, { supplierId: lcsc.id });
    expect(dup.status).toBe(409);

    // Rinominare il fornitore aggiorna la ricerca.
    await call(app, 'PUT', `/api/suppliers/${lcsc.id}`, { name: 'JLC Parts' });
    expect(await names('jlc')).toEqual(['Regolatore AMS1117']);

    await call(app, 'DELETE', `/api/items/${itemId}/suppliers/${link.body.id}`);
    expect(await names('C6186')).toEqual([]);
  });

  it('un carico con fornitore e prezzo collega il fornitore e aggiorna gli ultimi prezzi', async () => {
    expect((await stockIn({ supplierId: lcsc.id, unitPrice: 0.12 })).status).toBe(201);
    await stockIn({ supplierId: mouser.id, unitPrice: 0.35 });
    await stockIn({ supplierId: lcsc.id, unitPrice: 0.1 });
    await stockIn({}); // senza prezzo: non cambia l'ultimo prezzo

    const item = await getItem();
    expect(item.suppliers.map((s) => [s.supplier.name, s.lastPrice?.unitPrice])).toEqual([
      ['LCSC', 0.1],
      ['Mouser', 0.35],
    ]);
    expect(item.lastPrice).toMatchObject({ unitPrice: 0.1, supplier: { name: 'LCSC' } });

    const list = (await call<MovementList>(app, 'GET', `/api/items/${itemId}/movements`)).body;
    expect(list.movements[1]).toMatchObject({ supplier: { name: 'LCSC' }, unitPrice: 0.1 });
  });

  it('fornitore e prezzo solo sui carichi', async () => {
    await stockIn({});
    const res = await call(app, 'POST', `/api/items/${itemId}/movements`, {
      type: 'out',
      quantity: 1,
      note: 'x',
      unitPrice: 1,
    });
    expect(res.status).toBe(400);
    expect((await stockIn({ supplierId: 999 })).status).toBe(404);
  });

  it('un fornitore collegato non si elimina; uno solo usato nei movimenti sì', async () => {
    await stockIn({ supplierId: lcsc.id, unitPrice: 1 });
    expect((await call(app, 'DELETE', `/api/suppliers/${lcsc.id}`)).status).toBe(409);
    const link = (await getItem()).suppliers[0]!;
    await call(app, 'DELETE', `/api/items/${itemId}/suppliers/${link.id}`);
    expect((await call(app, 'DELETE', `/api/suppliers/${lcsc.id}`)).status).toBe(204);
    // Il movimento resta, senza fornitore.
    const list = (await call<MovementList>(app, 'GET', `/api/items/${itemId}/movements`)).body;
    expect(list.movements[0]).toMatchObject({ supplier: null, unitPrice: 1 });
  });

  it('configurazione: valuta', async () => {
    expect((await call<AppConfig>(app, 'GET', '/api/config')).body).toEqual({ currency: 'EUR' });
  });
});
