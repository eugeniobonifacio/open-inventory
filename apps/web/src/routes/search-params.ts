import type { CatalogFilters } from '../api/hooks';

const toId = (v: unknown) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/** Parametri di ricerca nell'URL (?q=&cat=&loc=): condivisibili e rispettano il "indietro". */
export const validateCatalogSearch = (s: Record<string, unknown>): CatalogFilters => ({
  q: typeof s.q === 'string' && s.q.trim() ? s.q : undefined,
  cat: toId(s.cat),
  loc: toId(s.loc),
  low: s.low === true || s.low === 'true' || s.low === 1 || s.low === '1' ? true : undefined,
});
