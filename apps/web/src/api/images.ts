import { useCallback, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ItemImage } from '@open-inventory/shared';
import { api, json } from './client';
import { keys } from './hooks';
import { compressImage } from '../lib/image';

// No crypto.randomUUID: it doesn't exist over non-localhost HTTP (smartphone on the LAN).
let nextPendingId = 1;

export interface PendingUpload {
  id: string;
  previewUrl: string;
}

/** Compresses and uploads a photo. `cover` puts it first. */
export async function uploadImage(itemId: number, file: File, cover = false) {
  const blob = await compressImage(file);
  const form = new FormData();
  form.append('file', blob, file.name.replace(/\.\w+$/, '') + '.jpg');
  return api<ItemImage[]>(`/items/${itemId}/images${cover ? '?cover=true' : ''}`, {
    method: 'POST',
    body: form,
  });
}

/** Compresses and uploads the photos one at a time, with an immediate preview of those in progress. */
export function useImageUpload(itemId: number) {
  const qc = useQueryClient();
  const [pending, setPending] = useState<PendingUpload[]>([]);

  const upload = useCallback(
    async (files: File[], opts: { cover?: boolean } = {}) => {
      const batch = files.map((f) => ({
        file: f,
        id: String(nextPendingId++),
        previewUrl: URL.createObjectURL(f),
      }));
      setPending((p) => [...p, ...batch]);
      const errors: unknown[] = [];
      // With cover=true they are uploaded in reverse, so the first one chosen really ends up first.
      const ordered = opts.cover ? [...batch].reverse() : batch;
      for (const b of ordered) {
        try {
          await uploadImage(itemId, b.file, opts.cover);
        } catch (err) {
          errors.push(err);
        } finally {
          URL.revokeObjectURL(b.previewUrl);
          setPending((p) => p.filter((x) => x.id !== b.id));
          void qc.invalidateQueries({ queryKey: keys.items });
        }
      }
      if (errors.length) throw errors[0];
    },
    [itemId, qc],
  );

  return { upload, pending };
}

export function useReorderImages(itemId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: number[]) =>
      api<ItemImage[]>(`/items/${itemId}/images/order`, json('PUT', { ids })),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.items }),
  });
}

export function useDeleteImage(itemId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (imageId: number) =>
      api<void>(`/items/${itemId}/images/${imageId}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.items }),
  });
}

/** Replaces a photo with the edited version (crop/rotation). */
export function useReplaceImage(itemId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ imageId, blob }: { imageId: number; blob: Blob }) => {
      const form = new FormData();
      form.append('file', blob, 'edited.jpg');
      return api<ItemImage>(`/items/${itemId}/images/${imageId}`, { method: 'PUT', body: form });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.items }),
  });
}
