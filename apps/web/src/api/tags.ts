import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Tag } from '@open-inventory/shared';
import { api, json } from './client';
import { keys } from './hooks';

/** Under 'items': saving a part can create or remove tags. */
export const tagKeys = { all: ['items', 'tags'] as const };

export const useTags = () =>
  useQuery({ queryKey: tagKeys.all, queryFn: () => api<Tag[]>('/tags') });

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: keys.items });
}

/** Renaming to an existing name merges the two tags. */
export function useRenameTag() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, name }: { id: number; name: string }) =>
      api<Tag>(`/tags/${id}`, json('PUT', { name })),
    onSuccess: invalidate,
  });
}

export function useDeleteTag() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/tags/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}
