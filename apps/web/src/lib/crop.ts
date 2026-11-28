export type Rotation = 0 | 90 | 180 | 270;

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Ritaglio in percentuale (come lo produce react-image-crop). */
export interface PercentCrop extends Rect {
  unit: '%';
}

export const rotate = (r: Rotation, dir: 1 | -1): Rotation =>
  ((r + dir * 90 + 360) % 360) as Rotation;

/** Dimensioni dell'immagine dopo la rotazione. */
export const rotatedSize = (w: number, h: number, r: Rotation) =>
  r === 90 || r === 270 ? { width: h, height: w } : { width: w, height: h };

/** Percentuali → pixel, arrotondati e contenuti nell'immagine. Ritaglio vuoto = immagine intera. */
export function toPixels(crop: PercentCrop | undefined, width: number, height: number): Rect {
  if (!crop || crop.width <= 0 || crop.height <= 0) return { x: 0, y: 0, width, height };
  const x = Math.max(0, Math.round((crop.x / 100) * width));
  const y = Math.max(0, Math.round((crop.y / 100) * height));
  return {
    x,
    y,
    width: Math.max(1, Math.min(width - x, Math.round((crop.width / 100) * width))),
    height: Math.max(1, Math.min(height - y, Math.round((crop.height / 100) * height))),
  };
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Cannot load image ${src}`));
    img.src = src;
  });
}

/** Canvas con l'immagine ruotata di `r` gradi in senso orario. */
export function rotatedCanvas(img: HTMLImageElement, r: Rotation): HTMLCanvasElement {
  const { width, height } = rotatedSize(img.naturalWidth, img.naturalHeight, r);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(width / 2, height / 2);
  ctx.rotate((r * Math.PI) / 180);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  return canvas;
}

export function cropCanvas(source: HTMLCanvasElement, rect: Rect): Promise<Blob> {
  const out = document.createElement('canvas');
  out.width = rect.width;
  out.height = rect.height;
  out
    .getContext('2d')!
    .drawImage(source, rect.x, rect.y, rect.width, rect.height, 0, 0, rect.width, rect.height);
  return new Promise((resolve, reject) =>
    out.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/jpeg', 0.9),
  );
}
