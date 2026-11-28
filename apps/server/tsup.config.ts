import { readFileSync } from 'node:fs';
import { defineConfig } from 'tsup';

const { version } = JSON.parse(readFileSync('../../package.json', 'utf8')) as { version: string };

export default defineConfig({
  entry: ['src/index.ts'],
  format: 'esm',
  target: 'node26',
  platform: 'node',
  clean: true,
  // Il pacchetto condiviso è TS sorgente: va incluso nel bundle.
  skipNodeModulesBundle: true,
  noExternal: ['@open-inventory/shared'],
  define: { __APP_VERSION__: JSON.stringify(version) },
  // Le migrazioni viaggiano accanto al bundle (vedi db/index.ts).
  onSuccess: 'rm -rf dist/drizzle && cp -R drizzle dist/',
});
