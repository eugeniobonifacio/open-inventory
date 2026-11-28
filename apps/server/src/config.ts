import path from 'node:path';

export interface Config {
  port: number;
  host: string;
  dataDir: string;
  /** Directory con la web app buildata; se assente il server espone solo le API. */
  webDir: string | null;
  /** Valuta dei prezzi, codice ISO 4217. */
  currency: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    port: Number(env.PORT ?? 8080),
    host: env.HOST ?? '0.0.0.0',
    dataDir: path.resolve(env.DATA_DIR ?? './data'),
    webDir: env.WEB_DIR ? path.resolve(env.WEB_DIR) : null,
    currency: (env.CURRENCY ?? 'EUR').toUpperCase(),
  };
}
