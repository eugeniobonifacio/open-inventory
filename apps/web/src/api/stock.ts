import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type {
  Movement,
  MovementInput,
  MovementList,
  MovementUpdateInput,
  MovementWithItemList,
  MovementsQuery,
  StockLine,
} from '@open-inventory/shared';
import { api, json } from './client';
import { keys, PAGE_SIZE } from './hooks';

export interface StockSnapshot {
  movement?: Movement;
  stock: number;
  lowStock: boolean;
  stockByLocation: StockLine[];
}

export const movementKeys = {
  list: (itemId: number, limit: number) => ['items', itemId, 'movements', limit] as const,
};

export const useMovements = (itemId: number, limit = 10) =>
  useQuery({
    queryKey: movementKeys.list(itemId, limit),
    queryFn: () => api<MovementList>(`/items/${itemId}/movements?limit=${limit}`),
  });

/** The part is passed on submit: the same dialog records movements on different parts. */
export function useAddMovement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, data }: { itemId: number; data: MovementInput }) =>
      api<StockSnapshot>(`/items/${itemId}/movements`, json('POST', data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.items }),
  });
}

export function useUpdateMovement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, id, data }: { itemId: number; id: number; data: MovementUpdateInput }) =>
      api<StockSnapshot>(`/items/${itemId}/movements/${id}`, json('PUT', data)),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.items }),
  });
}

export function useDeleteMovement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, id }: { itemId: number; id: number }) =>
      api<StockSnapshot>(`/items/${itemId}/movements/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.items }),
  });
}

/** General list of movements, with filters, one page at a time (offset-based, appended). */
export function useAllMovements(f: Omit<MovementsQuery, 'offset' | 'limit'>) {
  return useInfiniteQuery({
    queryKey: ['items', 'movements', f],
    queryFn: ({ pageParam }) => {
      const qs = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(pageParam) });
      for (const [k, v] of Object.entries(f)) if (v !== undefined) qs.set(k, String(v));
      return api<MovementWithItemList>(`/movements?${qs}`);
    },
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + p.movements.length, 0);
      return loaded < last.total && last.movements.length > 0 ? loaded : undefined;
    },
    placeholderData: keepPreviousData,
  });
}
