import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ZipArchive } from 'archiver';
import type Database from 'better-sqlite3';
import type { ItemsRepo } from './items-repo.js';

/**
 * Full backup: consistent copy of the database (SQLite backup API, works while the app is in use)
 * + all uploaded files. Restore by extracting the ZIP into the data folder with the server stopped.
 */
export async function createBackup(sqlite: Database.Database, filesRoot: string) {
  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'oi-backup-'));
  const dbCopy = path.join(tmpDir, 'inventory.db');
  await sqlite.backup(dbCopy);

  const zip = new ZipArchive({ zlib: { level: 6 } });
  zip.file(dbCopy, { name: 'inventory.db' });
  if (fs.existsSync(filesRoot)) zip.directory(filesRoot, 'files');
  zip.append(
    [
      'Open Inventory backup',
      `Created: ${new Date().toISOString()}`,
      '',
      'Restore: stop the server, then extract this archive into the data directory',
      '(DATA_DIR, /data in Docker), replacing inventory.db and files/.',
      '',
    ].join('\n'),
    { name: 'README.txt' },
  );
  const cleanup = () => fs.promises.rm(tmpDir, { recursive: true, force: true });
  zip.on('end', () => void cleanup());
  zip.on('error', () => void cleanup());
  void zip.finalize();
  return zip;
}

/** CSV field per RFC 4180; neutralizes formulas for Excel/LibreOffice (CSV injection). */
export function csvField(v: unknown): string {
  if (v === null || v === undefined) return '';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s) && typeof v === 'string') s = `'${s}`;
  return /[",\n\r;]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

const PAGE = 200;

/** All parts with stock, suppliers and last price. UTF-8 BOM for Excel. */
export function itemsCsv(items: ItemsRepo): string {
  const header = [
    'id',
    'name',
    'sku',
    'category',
    'location',
    'unit',
    'stock',
    'min_stock',
    'parameters',
    'tags',
    'suppliers',
    'last_price',
    'description',
    'notes',
  ];
  const rows: string[] = [header.join(',')];
  for (let offset = 0; ; offset += PAGE) {
    const page = items.search({ q: '', limit: PAGE, offset });
    for (const s of page.items) {
      const it = items.get(s.id);
      rows.push(
        [
          it.id,
          it.name,
          it.sku,
          it.category?.path.join(' / '),
          it.location?.path.join(' / '),
          it.unit,
          it.stock,
          it.minStock,
          Object.entries(it.parameters)
            .map(([k, v]) => `${k}=${v}`)
            .join('; '),
          it.tags.map((t) => t.name).join('; '),
          it.suppliers
            .map((l) => (l.supplierSku ? `${l.supplier.name}:${l.supplierSku}` : l.supplier.name))
            .join('; '),
          it.lastPrice?.unitPrice,
          it.description,
          it.notes,
        ]
          .map(csvField)
          .join(','),
      );
    }
    if (offset + PAGE >= page.total) break;
  }
  return '﻿' + rows.join('\r\n') + '\r\n';
}
