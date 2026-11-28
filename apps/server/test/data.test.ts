import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Item, TreeNode } from '@open-inventory/shared';
import { csvField } from '../src/export.js';
import { call, makeApp, multipart, type App } from './helpers.js';

describe('backup ed export', () => {
  let app: App & { dataDir: string };
  let item: Item;

  beforeEach(async () => {
    app = await makeApp();
    const loc = (
      await call<TreeNode>(app, 'POST', '/api/locations/ensure-path', { path: ['Lab', 'Cassetto'] })
    ).body;
    item = (
      await call<Item>(app, 'POST', '/api/items', {
        name: 'LED "rosso"',
        sku: 'LED-R5',
        locationId: loc.id,
        parameters: { colore: 'rosso', vf: '2V' },
        initialQuantity: 12,
        initialReason: 'iniziale',
        notes: '=HYPERLINK("http://evil")',
      })
    ).body;
    const png = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#f00' } })
      .png()
      .toBuffer();
    const { payload, headers } = multipart([{ filename: 'a.png', type: 'image/png', data: png }]);
    await app.inject({ method: 'POST', url: `/api/items/${item.id}/images`, payload, headers });
  });
  afterEach(() => app.close());

  it('lo ZIP contiene un database valido con i dati e i file caricati', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/backup' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('application/zip');
    expect(res.headers['content-disposition']).toMatch(/open-inventory-backup-\d{8}-\d{4}\.zip/);

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oi-restore-'));
    try {
      fs.writeFileSync(path.join(dir, 'b.zip'), res.rawPayload);
      execFileSync('unzip', ['-q', 'b.zip'], { cwd: dir });
      const db = new Database(path.join(dir, 'inventory.db'), { readonly: true });
      expect(db.prepare('SELECT name FROM items').all()).toEqual([{ name: 'LED "rosso"' }]);
      expect(db.prepare('SELECT count(*) AS n FROM movements').get()).toEqual({ n: 1 });
      db.close();
      const images = fs.readdirSync(path.join(dir, 'files', 'items', String(item.id)));
      expect(images.filter((f) => f.endsWith('.jpg'))).toHaveLength(1);
      expect(fs.existsSync(path.join(dir, 'README.txt'))).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('CSV dei componenti: intestazioni, virgolette, giacenza, niente formule', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/export/items.csv' });
    expect(res.headers['content-type']).toBe('text/csv; charset=utf-8');
    const text = res.body;
    expect(text.startsWith('﻿')).toBe(true);
    const [header, row] = text.slice(1).trim().split('\r\n');
    expect(header).toBe(
      'id,name,sku,category,location,unit,stock,min_stock,parameters,suppliers,last_price,description,notes',
    );
    expect(row).toContain('"LED ""rosso"""');
    expect(row).toContain('Lab / Cassetto');
    expect(row).toContain(',12,');
    expect(row).toContain('"colore=rosso; vf=2V"');
    expect(row).toContain(`"'=HYPERLINK(""http://evil"")"`);
  });

  it('csvField', () => {
    expect(csvField(null)).toBe('');
    expect(csvField(1.5)).toBe('1.5');
    expect(csvField(-3)).toBe('-3'); // i numeri negativi restano numeri
    expect(csvField('-3')).toBe("'-3");
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('a\nb')).toBe('"a\nb"');
  });
});
