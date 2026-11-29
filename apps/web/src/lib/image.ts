import { IMAGE_LIMITS } from '@open-inventory/shared';

/** Dimensions within a maximum side, keeping the aspect ratio. */
export function fitInside(w: number, h: number, max: number) {
  const scale = Math.min(1, max / Math.max(w, h));
  return { width: Math.round(w * scale), height: Math.round(h * scale) };
}

/**
 * Resizes and recompresses to JPEG before upload: a 12 MP photo goes from ~5 MB to ~0.5-1 MB,
 * which on a phone means a fast upload even on weak Wi-Fi. If the browser can't decode the
 * file (e.g. HEIC on Chrome) the original is sent and the server decides.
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
    // Already small and JPEG: no point recompressing.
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

/** Image files from a paste/drop event. */
export function imageFilesFrom(list: FileList | DataTransferItemList | null | undefined): File[] {
  if (!list) return [];
  const out: File[] = [];
  for (const entry of Array.from(list as ArrayLike<File | DataTransferItem>)) {
    const file = entry instanceof File ? entry : entry.kind === 'file' ? entry.getAsFile() : null;
    // Some Android cameras deliver the file without a MIME type: accept it and let the server decide.
    if (file && (file.type.startsWith('image/') || file.type === '')) out.push(file);
  }
  return out;
}
