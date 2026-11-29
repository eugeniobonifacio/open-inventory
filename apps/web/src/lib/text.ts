import { PATH_SEPARATOR } from '@open-inventory/shared';

/** Lowercase without accents: for client-side comparisons consistent with the server search. */
export const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** "Armadio / Cassetto 3" → ["Armadio", "Cassetto 3"] */
export const parsePath = (s: string) =>
  s
    .split(PATH_SEPARATOR)
    .map((p) => p.trim())
    .filter(Boolean);

export const PATH_JOIN = ' › ';
export const formatPath = (path: string[]) => path.join(PATH_JOIN);

/** All words of the query appear (as substrings) in the text. */
export function matchesAll(text: string, query: string) {
  const t = fold(text);
  return fold(query)
    .split(/[\s/›]+/)
    .filter(Boolean)
    .every((w) => t.includes(w));
}
