import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Item, ItemImage, SearchResult } from '@open-inventory/shared';
import { call, makeApp, multipart, type App } from './helpers.js';

const png = (w: number, h: number, color = '#ff0000') =>
  sharp({ create: { width: w, height: h, channels: 3, background: color } })
    .png()
    .toBuffer();

/** JPEG con orientamento EXIF 6 (ruotato di 90°) e un tag GPS da rimuovere. */
const rotatedJpegWithGps = () =>
  sharp({ create: { width: 400, height: 200, channels: 3, background: '#00ff00' } })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .withExif({ IFD3: { GPSLatitudeRef: 'N' } })
    .toBuffer();

describe('foto dei componenti', () => {
  let app: App & { dataDir: string };
  let itemId: number;

  const upload = async (files: Parameters<typeof multipart>[0], qs = '') => {
    const { payload, headers } = multipart(files);
    const res = await app.inject({
      method: 'POST',
      url: `/api/items/${itemId}/images${qs}`,
      payload,
      headers,
    });
    return { status: res.statusCode, body: res.json() as ItemImage[] };
  };
  const file = async (url: string) => app.inject({ method: 'GET', url });

  beforeEach(async () => {
    app = await makeApp();
    itemId = (await call<Item>(app, 'POST', '/api/items', { name: 'ESP32' })).body.id;
  });
  afterEach(() => app.close());

  it('genera tre varianti, ridimensionate, servibili e cacheabili', async () => {
    const res = await upload([
      { filename: 'big.png', type: 'image/png', data: await png(4000, 3000) },
    ]);
    expect(res.status).toBe(201);
    const [img] = res.body;
    expect(img).toMatchObject({ width: 2560, height: 1920 });

    for (const [variant, side, format] of [
      ['full', 2560, 'jpeg'],
      ['medium', 1280, 'webp'],
      ['thumb', 320, 'webp'],
    ] as const) {
      const r = await file(img!.urls[variant]);
      expect(r.statusCode).toBe(200);
      expect(r.headers['cache-control']).toContain('immutable');
      const meta = await sharp(r.rawPayload).metadata();
      expect(meta.format).toBe(format);
      expect(meta.width).toBe(side);
    }
  });

  it("applica l'orientamento EXIF e rimuove i metadati (GPS)", async () => {
    const data = await rotatedJpegWithGps();
    expect((await sharp(data).metadata()).exif).toBeDefined();
    const res = await upload([{ filename: 'cam.jpg', type: 'image/jpeg', data }]);
    const [img] = res.body;
    expect(img).toMatchObject({ width: 200, height: 400 });
    const meta = await sharp((await file(img!.urls.full)).rawPayload).metadata();
    expect(meta.exif).toBeUndefined();
    expect(meta.orientation ?? 1).toBe(1);
  });

  it('rifiuta file che non sono immagini, anche se dichiarati tali', async () => {
    const res = await upload([
      { filename: 'x.jpg', type: 'image/jpeg', data: Buffer.from('not an image') },
    ]);
    expect(res.status).toBe(415);
    expect(fs.readdirSync(path.join(app.dataDir, 'files'))).toEqual([]);
  });

  it('ordine: la prima è la copertina; riordino e cover=true', async () => {
    const a = (await upload([{ filename: 'a.png', type: 'image/png', data: await png(10, 10) }]))
      .body[0]!;
    const b = (await upload([{ filename: 'b.png', type: 'image/png', data: await png(10, 10) }]))
      .body[1]!;
    const item = (await call<Item>(app, 'GET', `/api/items/${itemId}`)).body;
    expect(item.images.map((i) => i.id)).toEqual([a.id, b.id]);
    expect(item.coverUrl).toBe(a.urls.thumb);

    const re = await call<ItemImage[]>(app, 'PUT', `/api/items/${itemId}/images/order`, {
      ids: [b.id, a.id],
    });
    expect(re.body.map((i) => i.id)).toEqual([b.id, a.id]);
    const bad = await call(app, 'PUT', `/api/items/${itemId}/images/order`, { ids: [a.id] });
    expect(bad.status).toBe(400);

    const c = await upload(
      [{ filename: 'c.png', type: 'image/png', data: await png(10, 10) }],
      '?cover=true',
    );
    expect(c.body[0]!.id).not.toBe(b.id);
    const search = (await call<SearchResult>(app, 'GET', '/api/items')).body;
    expect(search.items[0]!.coverUrl).toBe(c.body[0]!.urls.thumb);
  });

  it("upload multiplo in un'unica richiesta mantiene l'ordine", async () => {
    const res = await upload([
      { filename: '1.png', type: 'image/png', data: await png(10, 10) },
      { filename: '2.png', type: 'image/png', data: await png(20, 20) },
    ]);
    expect(res.body.map((i) => i.width)).toEqual([10, 20]);
  });

  it('eliminare foto e componente rimuove anche i file', async () => {
    const [img] = (
      await upload([{ filename: 'a.png', type: 'image/png', data: await png(10, 10) }])
    ).body;
    expect((await call(app, 'DELETE', `/api/items/${itemId}/images/${img!.id}`)).status).toBe(204);
    expect((await file(img!.urls.thumb)).statusCode).toBe(404);

    await upload([{ filename: 'b.png', type: 'image/png', data: await png(10, 10) }]);
    await call(app, 'DELETE', `/api/items/${itemId}`);
    expect(fs.existsSync(path.join(app.dataDir, 'files', 'items', String(itemId)))).toBe(false);
  });

  it('sostituzione (ritaglio): stesso id e posizione, nuovi URL, vecchi file rimossi', async () => {
    const first = (
      await upload([{ filename: 'a.png', type: 'image/png', data: await png(400, 300) }])
    ).body[0]!;
    await upload([{ filename: 'b.png', type: 'image/png', data: await png(10, 10) }]);
    const { payload, headers } = multipart([
      { filename: 'crop.jpg', type: 'image/jpeg', data: await png(120, 200) },
    ]);
    const res = await app.inject({
      method: 'PUT',
      url: `/api/items/${itemId}/images/${first.id}`,
      payload,
      headers,
    });
    expect(res.statusCode).toBe(200);
    const replaced = res.json() as ItemImage;
    expect(replaced).toMatchObject({ id: first.id, width: 120, height: 200 });
    expect(replaced.urls.thumb).not.toBe(first.urls.thumb);
    expect((await file(first.urls.full)).statusCode).toBe(404);
    const item = (await call<Item>(app, 'GET', `/api/items/${itemId}`)).body;
    expect(item.images[0]!.id).toBe(first.id); // resta la copertina

    const bad = multipart([{ filename: 'x.jpg', type: 'image/jpeg', data: Buffer.from('nope') }]);
    const r2 = await app.inject({
      method: 'PUT',
      url: `/api/items/${itemId}/images/${first.id}`,
      ...bad,
    });
    expect(r2.statusCode).toBe(415);
    expect((await file(replaced.urls.thumb)).statusCode).toBe(200); // la foto valida resta
  });

  it('404 per componente inesistente', async () => {
    itemId = 999;
    expect(
      (await upload([{ filename: 'a.png', type: 'image/png', data: await png(10, 10) }])).status,
    ).toBe(404);
  });
});
