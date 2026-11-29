/** Readable quantity: no needless decimals, locale separator. */
export const formatQty = (n: number, lang?: string) =>
  new Intl.NumberFormat(lang, { maximumFractionDigits: 3 }).format(n);

export const formatDateTime = (sqliteUtc: string, lang?: string) =>
  // SQLite CURRENT_TIMESTAMP is UTC without a time zone: "2026-11-28 18:41:34".
  new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(sqliteUtc.replace(' ', 'T') + 'Z'),
  );

/** Accepts comma or dot; returns NaN if it's not a number. */
export const parseQty = (s: string) => (s.trim() === '' ? NaN : Number(s.trim().replace(',', '.')));

/** Unit price: up to 4 decimals (parts costing a few cents), at least 2. */
export const formatPrice = (n: number, currency: string, lang?: string) =>
  new Intl.NumberFormat(lang, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(n);

/** Calendar date YYYY-MM-DD, without time zone (it's a day, not an instant). */
export const formatDay = (isoDay: string, lang?: string) => {
  const [y, m, d] = isoDay.split('-').map(Number);
  return new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(new Date(y!, m! - 1, d!));
};

/** Readable file size (KB/MB). */
export const formatBytes = (n: number, lang?: string) => {
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${new Intl.NumberFormat(lang, { maximumFractionDigits: i === 0 ? 0 : 1 }).format(v)} ${units[i]}`;
};
