import { describe, expect, it } from 'vitest';
import { rotate, rotatedSize, toPixels } from './crop';

describe('crop utils', () => {
  it('rotate gira in entrambi i sensi', () => {
    expect(rotate(0, 1)).toBe(90);
    expect(rotate(0, -1)).toBe(270);
    expect(rotate(270, 1)).toBe(0);
  });
  it('rotatedSize scambia i lati a 90/270', () => {
    expect(rotatedSize(400, 300, 90)).toEqual({ width: 300, height: 400 });
    expect(rotatedSize(400, 300, 180)).toEqual({ width: 400, height: 300 });
  });
  it('toPixels converte e limita ai bordi', () => {
    expect(toPixels({ unit: '%', x: 10, y: 20, width: 50, height: 50 }, 1000, 500)).toEqual({
      x: 100,
      y: 100,
      width: 500,
      height: 250,
    });
    expect(toPixels({ unit: '%', x: 90, y: 0, width: 20, height: 100 }, 100, 100).width).toBe(10);
  });
  it('ritaglio vuoto = immagine intera', () => {
    expect(toPixels(undefined, 80, 60)).toEqual({ x: 0, y: 0, width: 80, height: 60 });
    expect(toPixels({ unit: '%', x: 0, y: 0, width: 0, height: 0 }, 80, 60).width).toBe(80);
  });
});
