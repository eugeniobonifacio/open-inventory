// Generates the PWA icons (apps/web/public/icons) from the chip logo.
// Usage: node apps/server/scripts/generate-pwa-icons.mjs  (run from the repo root)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const outDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/public/icons');

/** `maskable`: square background and the chip inside the safe zone (Android may crop to a circle). */
const svg = (maskable) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" ${maskable ? '' : 'rx="7"'} fill="#0f766e"/>
  <g transform="translate(16 16) scale(${maskable ? 0.72 : 1}) translate(-16 -16)">
    <rect x="9" y="9" width="14" height="14" rx="2" fill="none" stroke="#fff" stroke-width="2"/>
    <path d="M13 5v4M19 5v4M13 23v4M19 23v4M5 13h4M5 19h4M23 13h4M23 19h4" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
  </g>
</svg>`;

const icons = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['maskable-512.png', 512, true],
  ['apple-touch-icon.png', 180, true],
];
for (const [name, size, maskable] of icons) {
  await sharp(Buffer.from(svg(maskable)), { density: (72 * size) / 32 })
    .resize(size, size)
    .png()
    .toFile(path.join(outDir, name));
  console.log(`✓ ${name}`);
}
