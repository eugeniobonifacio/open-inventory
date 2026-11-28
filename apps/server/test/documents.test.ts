import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Item, ItemDocument } from '@open-inventory/shared';
import { fileNameFrom } from '../src/documents.js';
import { call, makeApp, multipart, type App } from './helpers.js';

const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
const HTML = Buffer.from('<!doctype html><script>alert(1)</script>');

/** Server HTTP locale che imita i siti dei produttori. */
let site: http.Server;
let base: string;
beforeAll(async () => {
  site = http.createServer((req, res) => {
    if (req.url === '/ds/LM317.pdf') {
      res.writeHead(200, { 'content-type': 'application/pdf' }).end(PDF);
    } else if (req.url === '/download?id=42') {
      res
        .writeHead(200, {
          'content-type': 'application/octet-stream',
          'content-disposition': "attachment; filename*=UTF-8''Scheda%20tecnica%20%C2%B5C.pdf",
        })
        .end(PDF);
    } else if (req.url === '/redirect') {
      res.writeHead(302, { location: '/ds/LM317.pdf' }).end();
    } else if (req.url === '/page') {
      res.writeHead(200, { 'content-type': 'text/html' }).end(HTML);
    } else {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((r) => site.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => site.close(() => r())));

describe('documenti', () => {
  let app: App & { dataDir: string };
  let itemId: number;

  // I campi vanno prima del file: il multipart li legge in ordine.
  const upload = async (filename: string, data: Buffer, fields: Record<string, string> = {}) => {
    const boundary = '----oitest';
    const parts = Object.entries(fields).map(
      ([k, v]) => `--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`,
    );
    const payload = Buffer.concat([
      Buffer.from(parts.join('')),
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: application/octet-stream\r\n\r\n`,
      ),
      data,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const res = await app.inject({
      method: 'POST',
      url: `/api/items/${itemId}/documents`,
      payload,
      headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
    });
    return { status: res.statusCode, body: res.json() as ItemDocument };
  };
  const get = (url: string) => app.inject({ method: 'GET', url });

  beforeEach(async () => {
    app = await makeApp();
    itemId = (await call<Item>(app, 'POST', '/api/items', { name: 'LM317' })).body.id;
  });
  afterEach(() => app.close());

  it('carica un PDF con titolo e tipo; si apre nel browser', async () => {
    const doc = await upload('lm317.pdf', PDF, { title: 'Datasheet TI', docType: 'datasheet' });
    expect(doc.status).toBe(201);
    expect(doc.body).toMatchObject({
      title: 'Datasheet TI',
      docType: 'datasheet',
      fileName: 'lm317.pdf',
      mimeType: 'application/pdf',
    });
    const f = await get(doc.body.url);
    expect(f.statusCode).toBe(200);
    expect(f.headers['content-type']).toBe('application/pdf');
    expect(f.headers['content-disposition']).toMatch(/^inline; filename="lm317.pdf"/);
    expect(f.rawPayload.equals(PDF)).toBe(true);
    // Il titolo predefinito è il nome del file.
    const plain = await upload('schema.pdf', PDF);
    expect(plain.body.title).toBe('schema.pdf');
    expect((await get(`${doc.body.url}?download`)).headers['content-disposition']).toMatch(
      /^attachment/,
    );
  });

  it('un HTML caricato come documento non viene mai aperto dal browser', async () => {
    const doc = await upload('innocuo.pdf', HTML);
    expect(doc.body.mimeType).toBe('application/octet-stream');
    const f = await get(doc.body.url);
    expect(f.headers['content-type']).toBe('application/octet-stream');
    expect(f.headers['content-disposition']).toMatch(/^attachment/);
    expect(f.headers['x-content-type-options']).toBe('nosniff');
  });

  it('importa da URL: nome dal link o da Content-Disposition, redirect seguiti', async () => {
    const a = await call<ItemDocument>(app, 'POST', `/api/items/${itemId}/documents/from-url`, {
      url: `${base}/ds/LM317.pdf`,
      docType: 'datasheet',
    });
    expect(a.status).toBe(201);
    expect(a.body).toMatchObject({
      fileName: 'LM317.pdf',
      sourceUrl: `${base}/ds/LM317.pdf`,
      mimeType: 'application/pdf',
    });
    const b = await call<ItemDocument>(app, 'POST', `/api/items/${itemId}/documents/from-url`, {
      url: `${base}/download?id=42`,
    });
    expect(b.body.fileName).toBe('Scheda tecnica µC.pdf');
    const c = await call<ItemDocument>(app, 'POST', `/api/items/${itemId}/documents/from-url`, {
      url: `${base}/redirect`,
    });
    expect(c.body.fileName).toBe('LM317.pdf');
  });

  it('URL che porta a una pagina web o non risponde: errore chiaro', async () => {
    const page = await call<{ error: string }>(
      app,
      'POST',
      `/api/items/${itemId}/documents/from-url`,
      { url: `${base}/page` },
    );
    expect(page).toMatchObject({ status: 422, body: { error: 'not_a_file' } });
    const missing = await call<{ error: string }>(
      app,
      'POST',
      `/api/items/${itemId}/documents/from-url`,
      { url: `${base}/nope` },
    );
    expect(missing).toMatchObject({ status: 502, body: { error: 'fetch_failed' } });
    const bad = await call(app, 'POST', `/api/items/${itemId}/documents/from-url`, {
      url: 'ftp://x',
    });
    expect(bad.status).toBe(400);
  });

  it('miniatura, modifica, elenco nel componente, eliminazione con file', async () => {
    const doc = (await upload('ds.pdf', PDF)).body;
    const png = await sharp({
      create: { width: 600, height: 800, channels: 3, background: '#fff' },
    })
      .png()
      .toBuffer();
    const { payload, headers } = multipart([
      { filename: 'thumb.png', type: 'image/png', data: png },
    ]);
    const t = await app.inject({
      method: 'PUT',
      url: `/api/items/${itemId}/documents/${doc.id}/thumbnail`,
      payload,
      headers,
    });
    const withThumb = t.json() as ItemDocument;
    expect(withThumb.thumbUrl).toMatch(/-thumb\.webp$/);
    expect((await sharp((await get(withThumb.thumbUrl!)).rawPayload).metadata()).width).toBe(240);

    await call(app, 'PUT', `/api/items/${itemId}/documents/${doc.id}`, {
      title: 'Datasheet',
      docType: 'datasheet',
    });
    const item = (await call<Item>(app, 'GET', `/api/items/${itemId}`)).body;
    expect(item.documents).toMatchObject([{ title: 'Datasheet', docType: 'datasheet' }]);
    expect((await call<string[]>(app, 'GET', '/api/items/documents/types')).body).toEqual([
      'datasheet',
    ]);

    expect((await call(app, 'DELETE', `/api/items/${itemId}/documents/${doc.id}`)).status).toBe(
      204,
    );
    expect((await get(doc.url)).statusCode).toBe(404);
    const docsDir = path.join(app.dataDir, 'files', 'items', String(itemId), 'docs');
    expect(fs.readdirSync(docsDir)).toEqual([]);
  });

  it('file vuoto rifiutato', async () => {
    expect((await upload('vuoto.pdf', Buffer.alloc(0))).status).toBe(400);
  });
});

describe('fileNameFrom', () => {
  it.each([
    ['https://x/a/b/LM317.pdf?x=1', null, 'LM317.pdf'],
    ['https://x/dl', 'attachment; filename="ds.pdf"', 'ds.pdf'],
    ['https://x/dl', "attachment; filename*=UTF-8''%C2%B5.pdf", 'µ.pdf'],
    ['https://x/', null, null],
    ['https://x/..%2F..%2Fetc', null, '....etc'],
  ])('%s %s → %s', (url, cd, expected) => {
    expect(fileNameFrom(url, cd)).toBe(expected);
  });
});
