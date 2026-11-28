import type { TreeNode } from '@open-inventory/shared';

/** Conteggio componenti nel sottoalbero di ogni nodo. */
export function subtreeCounts(nodes: TreeNode[]): Map<number, number> {
  const counts = new Map(nodes.map((n) => [n.id, n.itemCount]));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (const n of nodes) {
    const seen = new Set<number>([n.id]);
    for (let p = n.parentId; p !== null && !seen.has(p); p = byId.get(p)?.parentId ?? null) {
      seen.add(p);
      counts.set(p, (counts.get(p) ?? 0) + n.itemCount);
    }
  }
  return counts;
}

export const depth = (n: TreeNode) => n.path.length - 1;
