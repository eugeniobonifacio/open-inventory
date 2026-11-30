import { parseQty } from './format';

export type PriceSource = 'unit' | 'total';

/** Plain number for an input field: locale decimal separator, no grouping. */
export const plainNumber = (n: number, lang: string | undefined, maxDecimals: number) =>
  new Intl.NumberFormat(lang, { useGrouping: false, maximumFractionDigits: maxDecimals }).format(n);

const round = (n: number, decimals: number) => Math.round(n * 10 ** decimals) / 10 ** decimals;

/**
 * Unit price and purchase total for a stock-in. The user types one of the two (`source`), the
 * other is derived from the quantity. Only the unit price is stored.
 */
export function derivePrices(
  input: { source: PriceSource; unitText: string; totalText: string; quantity: number },
  lang?: string,
) {
  const { source, unitText, totalText, quantity } = input;
  const qtyOk = Number.isFinite(quantity) && quantity > 0;

  if (source === 'total') {
    if (!totalText.trim())
      return { unitPrice: null, unitDisplay: '', totalDisplay: totalText, invalid: false };
    const total = parseQty(totalText);
    if (!Number.isFinite(total) || total < 0) {
      return { unitPrice: null, unitDisplay: '', totalDisplay: totalText, invalid: true };
    }
    if (!qtyOk)
      return { unitPrice: null, unitDisplay: '', totalDisplay: totalText, invalid: false };
    // Up to 6 decimals stored, so that quantity × unit price gives the total back.
    const unitPrice = round(total / quantity, 6);
    return {
      unitPrice,
      unitDisplay: plainNumber(unitPrice, lang, 4),
      totalDisplay: totalText,
      invalid: false,
    };
  }

  if (!unitText.trim())
    return { unitPrice: null, unitDisplay: unitText, totalDisplay: '', invalid: false };
  const unitPrice = parseQty(unitText);
  if (!Number.isFinite(unitPrice) || unitPrice < 0) {
    return { unitPrice: null, unitDisplay: unitText, totalDisplay: '', invalid: true };
  }
  return {
    unitPrice,
    unitDisplay: unitText,
    totalDisplay: qtyOk ? plainNumber(round(unitPrice * quantity, 2), lang, 2) : '',
    invalid: false,
  };
}
