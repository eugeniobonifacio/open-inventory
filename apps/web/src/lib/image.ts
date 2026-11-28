import { IMAGE_LIMITS } from '@open-inventory/shared';

/** Dimensioni dentro un lato massimo, mantenendo le proporzioni. */
export function fitInside(w: number, h: number, max: number) {
  const scale = Math.min(1, max / Math.max(w, h));
  return { width: Math.round(w * scale), height: Math.round(h * scale) };
}

/**
 * Ridimensiona e ricomprime in JPEG prima dell'upload: una foto da 12 MP passa da ~5 MB a ~0,5-1 MB,
 * che sul telefono vuol dire upload veloce anche con Wi-Fi debole. Se il browser non riesce a
 * decodificare il file (es. HEIC su Chrome) si invia l'originale e decide il server.
 */
export async function compressImage(
  file: File,
  maxSide: number = IMAGE_LIMITS.clientMaxSide,
): Promise<Blob> {
  if (typeof createImageBitmap !== 'function') return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return file;
  }
  try {
    const { width, height } = fitInside(bitmap.width, bitmap.height, maxSide);
    // Già piccola e JPEG: inutile ricomprimere.
    if (width === bitmap.width && file.type === 'image/jpeg' && file.size < 1_500_000) return file;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
    return blob && blob.size < file.size ? blob : file;
  } finally {
    bitmap.close();
  }
}

/** File immagine da un evento paste/drop. */
export function imageFilesFrom(list: FileList | DataTransferItemList | null | undefined): File[] {
  if (!list) return [];
  const out: File[] = [];
  for (const entry of Array.from(list as ArrayLike<File | DataTransferItem>)) {
    const file = entry instanceof File ? entry : entry.kind === 'file' ? entry.getAsFile() : null;
    // Alcune fotocamere Android consegnano il file senza tipo MIME: lo si accetta e decide il server.
    if (file && (file.type.startsWith('image/') || file.type === '')) out.push(file);
  }
  return out;
}
