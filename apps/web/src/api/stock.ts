import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
import { keys } from './hooks';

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

/** Il componente si passa all'invio: lo stesso dialogo registra movimenti su componenti diversi. */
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

/** Elenco generale dei movimenti, con filtri. */
export function useAllMovements(f: Omit<MovementsQuery, 'offset'>) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v !== undefined) qs.set(k, String(v));
  return useQuery({
    queryKey: ['items', 'movements', f],
    queryFn: () => api<MovementWithItemList>(`/movements?${qs}`),
    placeholderData: keepPreviousData,
  });
}
