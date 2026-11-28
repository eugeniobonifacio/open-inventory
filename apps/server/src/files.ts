import fs from 'node:fs/promises';
import path from 'node:path';

export const FILES_URL_PREFIX = '/files';

export type ImageVariant = 'full' | 'medium' | 'thumb';

const VARIANT_FILE: Record<ImageVariant, (key: string) => string> = {
  full: (k) => `${k}.jpg`,
  medium: (k) => `${k}-1280.webp`,
  thumb: (k) => `${k}-320.webp`,
};

const VARIANTS = Object.keys(VARIANT_FILE) as ImageVariant[];

/** Layout su disco: <root>/items/<itemId>/<fileKey>[-size].ext */
export class FileStore {
  constructor(readonly root: string) {}

  private itemDir(itemId: number) {
    return path.join(this.root, 'items', String(itemId));
  }

  imagePath(itemId: number, key: string, variant: ImageVariant) {
    return path.join(this.itemDir(itemId), VARIANT_FILE[variant](key));
  }

  imageUrl(itemId: number, key: string, variant: ImageVariant) {
    return `${FILES_URL_PREFIX}/items/${itemId}/${VARIANT_FILE[variant](key)}`;
  }

  async writeImage(itemId: number, key: string, variants: Record<ImageVariant, Buffer>) {
    await fs.mkdir(this.itemDir(itemId), { recursive: true });
    await Promise.all(
      VARIANTS.map((v) => fs.writeFile(this.imagePath(itemId, key, v), variants[v])),
    );
  }

  async removeImage(itemId: number, key: string) {
    await Promise.all(VARIANTS.map((v) => fs.rm(this.imagePath(itemId, key, v), { force: true })));
  }

  async removeItem(itemId: number) {
    await fs.rm(this.itemDir(itemId), { recursive: true, force: true });
  }

  // --- Documenti: <root>/items/<itemId>/docs/<fileKey> (senza estensione: serviti solo dalla rotta
  // dedicata con intestazioni sicure) + miniatura <fileKey>-thumb.webp servita come immagine. ---

  private docDir(itemId: number) {
    return path.join(this.itemDir(itemId), 'docs');
  }

  docPath(itemId: number, key: string) {
    return path.join(this.docDir(itemId), key);
  }

  docThumbUrl(itemId: number, key: string) {
    return `${FILES_URL_PREFIX}/items/${itemId}/docs/${key}-thumb.webp`;
  }

  async writeDoc(itemId: number, key: string, data: Buffer) {
    await fs.mkdir(this.docDir(itemId), { recursive: true });
    await fs.writeFile(this.docPath(itemId, key), data);
  }

  async writeDocThumb(itemId: number, key: string, data: Buffer) {
    await fs.mkdir(this.docDir(itemId), { recursive: true });
    await fs.writeFile(`${this.docPath(itemId, key)}-thumb.webp`, data);
  }

  async removeDoc(itemId: number, key: string) {
    await Promise.all([
      fs.rm(this.docPath(itemId, key), { force: true }),
      fs.rm(`${this.docPath(itemId, key)}-thumb.webp`, { force: true }),
    ]);
  }
}
