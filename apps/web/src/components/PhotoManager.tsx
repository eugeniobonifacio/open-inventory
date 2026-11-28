import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, Crop, Star, Trash2 } from 'lucide-react';
import clsx from 'clsx';
import type { ItemImage } from '@open-inventory/shared';
import { useDeleteImage, useImageUpload, useReorderImages, useReplaceImage } from '../api/images';
import { errorMessage } from '../lib/errors';
import { imageFilesFrom } from '../lib/image';
import { useToast } from '../lib/toast';
import { PendingTile } from './Gallery';
import { Lightbox } from './Lightbox';
import { PhotoEditor } from './PhotoEditor';
import { PhotoPicker } from './PhotoPicker';

/** Incolla (Ctrl+V) e trascina immagini sulla pagina, come nella v3. */
function usePasteAndDrop(onFiles: (files: File[]) => void) {
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = imageFilesFrom(e.clipboardData?.items);
      if (files.length) {
        e.preventDefault();
        onFiles(files);
      }
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [onFiles]);
  const dropProps = {
    onDragOver: (e: React.DragEvent) => {
      if (e.dataTransfer.types.includes('Files')) {
        e.preventDefault();
        setDragging(true);
      }
    },
    onDragLeave: () => setDragging(false),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const files = imageFilesFrom(e.dataTransfer.files);
      if (files.length) onFiles(files);
    },
  };
  return { dragging, dropProps };
}

function Section({
  children,
  dragging,
  dropProps,
}: { children: React.ReactNode } & ReturnType<typeof usePasteAndDrop>) {
  const { t } = useTranslation();
  return (
    <fieldset
      {...dropProps}
      className={clsx(
        'space-y-3 rounded-xl border-2 border-dashed p-3 transition-colors',
        dragging ? 'border-manage-500 bg-manage-50' : 'border-transparent',
      )}
    >
      <legend className="px-1 text-sm font-medium text-slate-700">{t('photos.title')}</legend>
      {children}
      <p className="hidden text-xs text-slate-500 md:block">{t('photos.pasteHint')}</p>
    </fieldset>
  );
}

/** Foto di un componente già salvato: upload immediato, riordino, copertina, eliminazione. */
export function PhotoManager({ itemId, images }: { itemId: number; images: ItemImage[] }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { upload, pending } = useImageUpload(itemId);
  const reorder = useReorderImages(itemId);
  const del = useDeleteImage(itemId);
  const replace = useReplaceImage(itemId);
  const [viewing, setViewing] = useState<number | null>(null);
  const [editing, setEditing] = useState<ItemImage | null>(null);

  const add = async (files: File[]) => {
    try {
      await upload(files);
    } catch (err) {
      toast(errorMessage(t, err), 'error');
    }
  };
  const paste = usePasteAndDrop((files) => void add(files));

  const move = (from: number, to: number) => {
    const ids = images.map((i) => i.id);
    const [id] = ids.splice(from, 1);
    ids.splice(to, 0, id!);
    reorder.mutate(ids, { onError: (err) => toast(errorMessage(t, err), 'error') });
  };
  const remove = (img: ItemImage) => {
    if (!window.confirm(t('photos.confirmDelete'))) return;
    del.mutate(img.id, { onError: (err) => toast(errorMessage(t, err), 'error') });
  };

  const saveEdit = async (blob: Blob) => {
    if (!editing) return;
    try {
      await replace.mutateAsync({ imageId: editing.id, blob });
      setEditing(null);
      toast(t('editor.saved'));
    } catch (err) {
      toast(errorMessage(t, err), 'error');
    }
  };

  const busy = reorder.isPending || del.isPending || replace.isPending;

  return (
    <Section {...paste}>
      {(images.length > 0 || pending.length > 0) && (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {images.map((img, i) => (
            <li key={img.id} className="group relative">
              <button
                type="button"
                onClick={() => setViewing(i)}
                className="block aspect-square w-full overflow-hidden rounded-lg bg-slate-100"
                aria-label={t('photos.enlarge')}
              >
                <img
                  src={img.urls.thumb}
                  alt=""
                  className="size-full object-cover"
                  loading="lazy"
                />
              </button>
              {i === 0 && (
                <span className="absolute top-1 left-1 rounded bg-manage-700 px-1.5 py-0.5 text-[10px] font-semibold text-white uppercase">
                  {t('photos.cover')}
                </span>
              )}
              <div className="mt-1 flex justify-between">
                <IconBtn
                  label={t('photos.moveLeft')}
                  disabled={busy || i === 0}
                  onClick={() => move(i, i - 1)}
                >
                  <ArrowLeft className="size-4" aria-hidden />
                </IconBtn>
                <IconBtn
                  label={t('photos.makeCover')}
                  disabled={busy || i === 0}
                  onClick={() => move(i, 0)}
                >
                  <Star className="size-4" aria-hidden />
                </IconBtn>
                <IconBtn label={t('editor.title')} disabled={busy} onClick={() => setEditing(img)}>
                  <Crop className="size-4" aria-hidden />
                </IconBtn>
                <IconBtn
                  label={t('photos.moveRight')}
                  disabled={busy || i === images.length - 1}
                  onClick={() => move(i, i + 1)}
                >
                  <ArrowRight className="size-4" aria-hidden />
                </IconBtn>
                <IconBtn
                  label={t('common.delete')}
                  disabled={busy}
                  onClick={() => remove(img)}
                  danger
                >
                  <Trash2 className="size-4" aria-hidden />
                </IconBtn>
              </div>
            </li>
          ))}
          {pending.map((p) => (
            <li key={p.id}>
              <PendingTile p={p} className="aspect-square w-full" />
            </li>
          ))}
        </ul>
      )}
      <PhotoPicker onFiles={(files) => void add(files)} />
      {editing && (
        <PhotoEditor src={editing.urls.full} onCancel={() => setEditing(null)} onSave={saveEdit} />
      )}
      {viewing !== null && (
        <Lightbox
          images={images}
          index={viewing}
          onIndex={setViewing}
          onClose={() => setViewing(null)}
        />
      )}
    </Section>
  );
}

export interface DraftPhoto {
  file: File;
  url: string;
}

export const toDrafts = (files: File[]): DraftPhoto[] =>
  files.map((file) => ({ file, url: URL.createObjectURL(file) }));
export const revokeDrafts = (drafts: DraftPhoto[]) =>
  drafts.forEach((d) => URL.revokeObjectURL(d.url));

/** Foto scelte prima che il componente esista: restano in memoria e si caricano dopo il salvataggio. */
export function DraftPhotos({
  drafts,
  onChange,
}: {
  drafts: DraftPhoto[];
  onChange: (drafts: DraftPhoto[]) => void;
}) {
  const { t } = useTranslation();
  const add = (files: File[]) => onChange([...drafts, ...toDrafts(files)]);
  const paste = usePasteAndDrop(add);
  const [editing, setEditing] = useState<DraftPhoto | null>(null);

  const saveEdit = async (blob: Blob) => {
    if (!editing) return;
    const name = editing.file.name.replace(/\.\w+$/, '') + '.jpg';
    const [edited] = toDrafts([new File([blob], name, { type: 'image/jpeg' })]);
    URL.revokeObjectURL(editing.url);
    onChange(drafts.map((d) => (d === editing ? edited! : d)));
    setEditing(null);
  };

  return (
    <Section {...paste}>
      {drafts.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {drafts.map((d, i) => (
            <li key={d.url} className="relative">
              <img src={d.url} alt="" className="aspect-square w-full rounded-lg object-cover" />
              {i === 0 && (
                <span className="absolute top-1 left-1 rounded bg-manage-700 px-1.5 py-0.5 text-[10px] font-semibold text-white uppercase">
                  {t('photos.cover')}
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(d.url);
                  onChange(drafts.filter((x) => x !== d));
                }}
                className="absolute top-1 right-1 rounded-full bg-black/60 p-1 text-white"
                aria-label={t('common.remove')}
              >
                <Trash2 className="size-3.5" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => setEditing(d)}
                className="absolute right-1 bottom-1 rounded-full bg-black/60 p-1.5 text-white"
                aria-label={t('editor.title')}
              >
                <Crop className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <PhotoPicker onFiles={add} />
      {drafts.length > 0 && <p className="text-xs text-slate-500">{t('photos.draftHint')}</p>}
      {editing && (
        <PhotoEditor src={editing.url} onCancel={() => setEditing(null)} onSave={saveEdit} />
      )}
    </Section>
  );
}

function IconBtn({
  label,
  onClick,
  disabled,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={clsx(
        'rounded p-1.5 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent',
        danger ? 'text-red-600' : 'text-slate-600',
      )}
    >
      {children}
    </button>
  );
}
