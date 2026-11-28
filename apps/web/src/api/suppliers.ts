import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AppConfig,
  ItemSupplier,
  ItemSupplierInput,
  Supplier,
  SupplierInput,
} from '@open-inventory/shared';
import { api, json } from './client';
import { keys } from './hooks';

export const supplierKeys = { all: ['suppliers'] as const, config: ['config'] as const };

export const useConfig = () =>
  useQuery({
    queryKey: supplierKeys.config,
    queryFn: () => api<AppConfig>('/config'),
    staleTime: Infinity,
  });

export const useSuppliers = () =>
  useQuery({ queryKey: supplierKeys.all, queryFn: () => api<Supplier[]>('/suppliers') });

/** Fornitori e componenti si influenzano (nomi nei collegamenti, conteggi): si invalidano insieme. */
function useInvalidate() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: supplierKeys.all }),
      qc.invalidateQueries({ queryKey: keys.items }),
    ]);
}

export function useSaveSupplier() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, data }: { id?: number; data: SupplierInput }) =>
      id
        ? api<Supplier>(`/suppliers/${id}`, json('PUT', data))
        : api<Supplier>('/suppliers', json('POST', data)),
    onSuccess: invalidate,
  });
}

export function useDeleteSupplier() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/suppliers/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}

export function useSaveItemSupplier(itemId: number) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, data }: { id?: number; data: ItemSupplierInput }) =>
      id
        ? api<ItemSupplier>(`/items/${itemId}/suppliers/${id}`, json('PUT', data))
        : api<ItemSupplier>(`/items/${itemId}/suppliers`, json('POST', data)),
    onSuccess: invalidate,
  });
}

export function useDeleteItemSupplier(itemId: number) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/items/${itemId}/suppliers/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}
