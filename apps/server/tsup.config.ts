import { readFileSync } from 'node:fs';
import { defineConfig } from 'tsup';

const { version } = JSON.parse(readFileSync('../../package.json', 'utf8')) as { version: string };

export default defineConfig({
  entry: ['src/index.ts'],
  format: 'esm',
  target: 'node26',
  platform: 'node',
  clean: true,
  // The shared package is TS source: it must be included in the bundle.
  skipNodeModulesBundle: true,
  noExternal: ['@open-inventory/shared'],
  define: { __APP_VERSION__: JSON.stringify(version) },
  // Migrations travel next to the bundle (see db/index.ts).
  onSuccess: 'rm -rf dist/drizzle && cp -R drizzle dist/',
});
