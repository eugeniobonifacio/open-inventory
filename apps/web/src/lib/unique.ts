/**
 * Drops repeated ids, keeping the first. With offset paging, a part added while scrolling shifts
 * the following pages and one element can arrive twice.
 */
export function uniqueById<T extends { id: number }>(list: T[]): T[] {
  const seen = new Set<number>();
  return list.filter((x) => (seen.has(x.id) ? false : (seen.add(x.id), true)));
}
