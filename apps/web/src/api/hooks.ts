import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  Item,
  ItemCreateInput,
  ItemInput,
  SearchResult,
  TreeKind,
  TreeNode,
  TreeNodeInput,
} from '@open-inventory/shared';
import { api, json } from './client';

export interface CatalogFilters {
  q?: string;
  cat?: number;
  loc?: number;
  /** Only parts below minimum stock. */
  low?: boolean;
  /** Tag ids: parts must have all of them. */
  tags?: number[];
}

export const keys = {
  items: ['items'] as const,
  search: (f: CatalogFilters, limit: number) => ['items', 'search', f, limit] as const,
  item: (id: number) => ['items', id] as const,
  suggestions: ['items', 'suggestions'] as const,
  tree: (kind: TreeKind) => ['tree', kind] as const,
};

export function useSearch(f: CatalogFilters, limit = 50) {
  const qs = new URLSearchParams({ limit: String(limit) });
  if (f.q) qs.set('q', f.q);
  if (f.cat) qs.set('categoryId', String(f.cat));
  if (f.loc) qs.set('locationId', String(f.loc));
  if (f.low) qs.set('lowStock', 'true');
  if (f.tags?.length) qs.set('tagIds', f.tags.join(','));
  return useQuery({
    queryKey: keys.search(f, limit),
    queryFn: () => api<SearchResult>(`/items?${qs}`),
    placeholderData: keepPreviousData,
  });
}

/** `id` null = no part selected (the query stays idle). */
export const useItem = (id: number | null) =>
  useQuery({
    queryKey: keys.item(id ?? 0),
    queryFn: () => api<Item>(`/items/${id}`),
    enabled: id !== null,
  });

export const useSuggestions = () =>
  useQuery({
    queryKey: keys.suggestions,
    queryFn: () => api<{ parameterKeys: string[]; units: string[] }>('/items/suggestions'),
  });

export const useTree = (kind: TreeKind) =>
  useQuery({ queryKey: keys.tree(kind), queryFn: () => api<TreeNode[]>(`/${kind}`) });

/** After every write: trees (counts) and parts (paths) may have changed. */
function useInvalidateCatalog() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: keys.items }),
      qc.invalidateQueries({ queryKey: ['tree'] }),
    ]);
}

export function useSaveItem() {
  const invalidate = useInvalidateCatalog();
  return useMutation({
    mutationFn: ({ id, data }: { id?: number; data: ItemInput | ItemCreateInput }) =>
      id ? api<Item>(`/items/${id}`, json('PUT', data)) : api<Item>('/items', json('POST', data)),
    onSuccess: invalidate,
  });
}

export function useDeleteItem() {
  const invalidate = useInvalidateCatalog();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/items/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}

export function useSaveNode(kind: TreeKind) {
  const invalidate = useInvalidateCatalog();
  return useMutation({
    mutationFn: ({ id, data }: { id?: number; data: TreeNodeInput }) =>
      id
        ? api<TreeNode>(`/${kind}/${id}`, json('PUT', data))
        : api<TreeNode>(`/${kind}`, json('POST', data)),
    onSuccess: invalidate,
  });
}

export function useEnsurePath(kind: TreeKind) {
  const invalidate = useInvalidateCatalog();
  return useMutation({
    mutationFn: (path: string[]) => api<TreeNode>(`/${kind}/ensure-path`, json('POST', { path })),
    onSuccess: invalidate,
  });
}

export function useDeleteNode(kind: TreeKind) {
  const invalidate = useInvalidateCatalog();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/${kind}/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}
