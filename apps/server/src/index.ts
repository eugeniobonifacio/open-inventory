import fs from 'node:fs';
import path from 'node:path';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig();

// Errore chiaro subito, invece di un fallimento al primo salvataggio. Si prova a scrivere davvero:
// su alcuni filesystem (es. cartelle condivise di Docker Desktop) access(W_OK) risponde il falso.
try {
  fs.mkdirSync(config.dataDir, { recursive: true });
  const probe = path.join(config.dataDir, `.write-test-${process.pid}`);
  fs.writeFileSync(probe, '');
  fs.rmSync(probe);
} catch {
  const uid = process.getuid?.() ?? '?';
  console.error(
    [
      `Open Inventory: the data directory is not writable: ${config.dataDir}`,
      `The server runs as uid ${uid}. Fix one of:`,
      `  - give the directory to that user:   sudo chown -R ${uid} <data dir>`,
      '  - Docker: run as the directory owner: docker run --user "$(id -u):$(id -g)" …',
      '  - or point DATA_DIR to a writable directory.',
    ].join('\n'),
  );
  process.exit(1);
}

const app = await buildApp({ config, logger: true });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => void app.close().then(() => process.exit(0)));
}

await app.listen({ port: config.port, host: config.host });
