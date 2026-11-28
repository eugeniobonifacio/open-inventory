/** Quantità leggibile: niente decimali inutili, separatore locale. */
export const formatQty = (n: number, lang?: string) =>
  new Intl.NumberFormat(lang, { maximumFractionDigits: 3 }).format(n);

export const formatDateTime = (sqliteUtc: string, lang?: string) =>
  // SQLite CURRENT_TIMESTAMP è UTC senza fuso: "2026-11-28 18:41:34".
  new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(sqliteUtc.replace(' ', 'T') + 'Z'),
  );

/** Accetta virgola o punto; restituisce NaN se non è un numero. */
export const parseQty = (s: string) => (s.trim() === '' ? NaN : Number(s.trim().replace(',', '.')));

/** Prezzo unitario: fino a 4 decimali (componenti da pochi centesimi), almeno 2. */
export const formatPrice = (n: number, currency: string, lang?: string) =>
  new Intl.NumberFormat(lang, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(n);

/** Data di calendario YYYY-MM-DD, senza fuso (è un giorno, non un istante). */
export const formatDay = (isoDay: string, lang?: string) => {
  const [y, m, d] = isoDay.split('-').map(Number);
  return new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(new Date(y!, m! - 1, d!));
};

/** Dimensione file leggibile (KB/MB). */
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
