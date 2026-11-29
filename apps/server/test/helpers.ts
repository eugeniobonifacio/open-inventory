import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';

export type App = Awaited<ReturnType<typeof buildApp>>;

/** App with an in-memory DB and a temporary data folder (removed on close). */
export async function makeApp() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oi-test-'));
  const app = await buildApp({ config: loadConfig({ DATA_DIR: dataDir }), dbFile: ':memory:' });
  app.addHook('onClose', () => fs.rmSync(dataDir, { recursive: true, force: true }));
  return Object.assign(app, { dataDir });
}

export async function call<T = unknown>(app: App, method: string, url: string, body?: unknown) {
  const res = await app.inject({ method: method as 'GET', url, payload: body as object });
  return { status: res.statusCode, body: (res.body ? res.json() : undefined) as T };
}

/** multipart/form-data body with one or more files. */
export function multipart(
  files: { name?: string; filename: string; type: string; data: Buffer }[],
) {
  const boundary = `----oi${Math.random().toString(16).slice(2)}`;
  const chunks: Buffer[] = [];
  for (const f of files) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${f.name ?? 'file'}"; filename="${f.filename}"\r\n` +
          `Content-Type: ${f.type}\r\n\r\n`,
      ),
      f.data,
      Buffer.from('\r\n'),
    );
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return {
    payload: Buffer.concat(chunks),
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
  };
}
