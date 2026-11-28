import { describe, expect, it } from 'vitest';
import { formatPrice, formatQty, parseQty } from './format';

describe('format', () => {
  it('formatQty', () => {
    expect(formatQty(12, 'it')).toBe('12');
    expect(formatQty(10.3, 'it')).toBe('10,3');
    expect(formatQty(1234.5, 'en')).toBe('1,234.5');
  });

  it('parseQty accetta la virgola', () => {
    expect(parseQty('2,5')).toBe(2.5);
    expect(parseQty(' 3 ')).toBe(3);
    expect(parseQty('')).toBeNaN();
    expect(parseQty('abc')).toBeNaN();
  });

  it('formatPrice mantiene i centesimi e i decimali dei componenti economici', () => {
    expect(formatPrice(0.1, 'EUR', 'it')).toBe('0,10 €');
    expect(formatPrice(0.0123, 'EUR', 'it')).toBe('0,0123 €');
  });
});
