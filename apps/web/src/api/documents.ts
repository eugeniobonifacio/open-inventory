import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  DocumentFromUrlInput,
  DocumentUpdateInput,
  ItemDocument,
} from '@open-inventory/shared';
import { pdfFirstPageImage } from '../lib/pdfThumb';
import { api, json } from './client';
import { keys } from './hooks';

export const useDocumentTypes = () =>
  useQuery({
    queryKey: ['items', 'documents', 'types'],
    queryFn: () => api<string[]>('/items/documents/types'),
  });

/**
 * Per i PDF prova a creare l'anteprima della prima pagina. Se non riesce (PDF protetto, browser
 * senza supporto…) il documento resta valido, solo senza miniatura.
 */
async function attachPdfThumb(itemId: number, doc: ItemDocument, data?: ArrayBuffer) {
  if (doc.mimeType !== 'application/pdf') return doc;
  try {
    const bytes = data ?? (await (await fetch(doc.url)).arrayBuffer());
    const image = await pdfFirstPageImage(bytes);
    const form = new FormData();
    form.append('file', image, 'thumb.png');
    return await api<ItemDocument>(`/items/${itemId}/documents/${doc.id}/thumbnail`, {
      method: 'PUT',
      body: form,
    });
  } catch {
    return doc;
  }
}

function useInvalidateItems() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: keys.items });
}

export function useUploadDocument(itemId: number) {
  const invalidate = useInvalidateItems();
  return useMutation({
    mutationFn: async ({
      file,
      title,
      docType,
    }: {
      file: File;
      title?: string;
      docType?: string;
    }) => {
      const form = new FormData();
      // I campi prima del file: il server li legge in ordine.
      if (title) form.append('title', title);
      if (docType) form.append('docType', docType);
      form.append('file', file, file.name);
      const doc = await api<ItemDocument>(`/items/${itemId}/documents`, {
        method: 'POST',
        body: form,
      });
      return attachPdfThumb(itemId, doc, await file.arrayBuffer());
    },
    onSuccess: invalidate,
  });
}

export function useDocumentFromUrl(itemId: number) {
  const invalidate = useInvalidateItems();
  return useMutation({
    mutationFn: async (input: DocumentFromUrlInput) => {
      const doc = await api<ItemDocument>(
        `/items/${itemId}/documents/from-url`,
        json('POST', input),
      );
      return attachPdfThumb(itemId, doc);
    },
    onSuccess: invalidate,
  });
}

export function useUpdateDocument(itemId: number) {
  const invalidate = useInvalidateItems();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: DocumentUpdateInput }) =>
      api<ItemDocument>(`/items/${itemId}/documents/${id}`, json('PUT', data)),
    onSuccess: invalidate,
  });
}

export function useDeleteDocument(itemId: number) {
  const invalidate = useInvalidateItems();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/items/${itemId}/documents/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}
