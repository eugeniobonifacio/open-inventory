import type { CatalogFilters } from '../api/hooks';

const toId = (v: unknown) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/** Search parameters in the URL (?q=&cat=&loc=): shareable and they respect "back". */
/** `?tags=[1,3]` (router JSON) or `?tags=1,3` (hand-written links). */
const toIds = (v: unknown) => {
  const list = Array.isArray(v)
    ? v
    : typeof v === 'string'
      ? v.split(',')
      : typeof v === 'number'
        ? [v]
        : [];
  const ids = [...new Set(list.map(toId).filter((n): n is number => n !== undefined))];
  return ids.length ? ids : undefined;
};

export const validateCatalogSearch = (s: Record<string, unknown>): CatalogFilters => ({
  q: typeof s.q === 'string' && s.q.trim() ? s.q : undefined,
  cat: toId(s.cat),
  loc: toId(s.loc),
  low: s.low === true || s.low === 'true' || s.low === 1 || s.low === '1' ? true : undefined,
  tags: toIds(s.tags),
});
