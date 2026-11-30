import { describe, expect, it } from 'vitest';
import { derivePrices } from './price';

const total = (totalText: string, quantity: number) =>
  derivePrices({ source: 'total', unitText: '', totalText, quantity }, 'it');
const unit = (unitText: string, quantity: number) =>
  derivePrices({ source: 'unit', unitText, totalText: '', quantity }, 'it');

describe('derivePrices', () => {
  it('computes the unit price from the purchase total', () => {
    expect(total('12,99', 5)).toMatchObject({
      unitPrice: 2.598,
      unitDisplay: '2,598',
      invalid: false,
    });
    // 10 / 3: stored with 6 decimals, shown with 4.
    expect(total('10', 3)).toMatchObject({ unitPrice: 3.333333, unitDisplay: '3,3333' });
  });

  it('computes the total from the unit price', () => {
    expect(unit('0,012', 100)).toMatchObject({ unitPrice: 0.012, totalDisplay: '1,2' });
    expect(unit('2.598', 5)).toMatchObject({ unitPrice: 2.598, totalDisplay: '12,99' });
  });

  it('waits for a quantity before deriving', () => {
    expect(total('12,99', NaN)).toMatchObject({ unitPrice: null, invalid: false });
    expect(unit('1', 0)).toMatchObject({ unitPrice: 1, totalDisplay: '' });
  });

  it('flags invalid numbers and treats empty as no price', () => {
    expect(total('abc', 5).invalid).toBe(true);
    expect(unit('-1', 5).invalid).toBe(true);
    expect(total('', 5)).toMatchObject({ unitPrice: null, invalid: false });
    expect(unit('', 5)).toMatchObject({ unitPrice: null, invalid: false });
  });
});
