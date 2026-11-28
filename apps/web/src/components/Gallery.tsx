import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ImageOff, Loader2 } from 'lucide-react';
import clsx from 'clsx';
import type { ItemImage } from '@open-inventory/shared';
import type { PendingUpload } from '../api/images';
import { Lightbox } from './Lightbox';

/** Galleria della scheda (Consulta): copertina grande + striscia di miniature. */
export function Gallery({
  images,
  pending = [],
}: {
  images: ItemImage[];
  pending?: PendingUpload[];
}) {
  const { t } = useTranslation();
  const [current, setCurrent] = useState(0);
  // Quando arriva una foto nuova (es. appena scattata) la si mostra subito, invece di lasciarla
  // in fondo alla striscia di miniature.
  const [knownIds, setKnownIds] = useState(() => images.map((i) => i.id));
  const ids = images.map((i) => i.id);
  if (ids.join() !== knownIds.join()) {
    const added = ids.findLastIndex((id) => !knownIds.includes(id));
    setKnownIds(ids);
    if (added >= 0) setCurrent(added);
  }
  const [open, setOpen] = useState(false);
  const main = images[Math.min(current, images.length - 1)];

  if (images.length === 0 && pending.length === 0) {
    return (
      <div className="flex h-24 w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300 bg-white text-slate-400 md:h-48">
        <ImageOff className="size-8" aria-hidden />
        <span className="text-sm">{t('photos.none')}</span>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {main ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="block w-full overflow-hidden rounded-xl bg-slate-100"
          aria-label={t('photos.enlarge')}
        >
          <img
            src={main.urls.medium}
            alt=""
            width={main.width}
            height={main.height}
            className="mx-auto max-h-[60vh] w-auto object-contain"
          />
        </button>
      ) : (
        <PendingTile p={pending[0]!} className="aspect-[4/3] w-full" />
      )}
      {(images.length > 1 || pending.length > 0) && (
        <ul className="flex gap-2 overflow-x-auto pb-1">
          {images.map((img, i) => (
            <li key={img.id} className="shrink-0">
              <button
                type="button"
                onClick={() => setCurrent(i)}
                className={clsx(
                  'block size-16 overflow-hidden rounded-lg ring-2 ring-offset-1',
                  img === main ? 'ring-brand-600' : 'ring-transparent',
                )}
              >
                <img
                  src={img.urls.thumb}
                  alt=""
                  className="size-full object-cover"
                  loading="lazy"
                />
              </button>
            </li>
          ))}
          {pending.map((p) => (
            <li key={p.id} className="shrink-0">
              <PendingTile p={p} className="size-16" />
            </li>
          ))}
        </ul>
      )}
      {open && (
        <Lightbox
          images={images}
          index={current}
          onIndex={setCurrent}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

export function PendingTile({ p, className }: { p: PendingUpload; className?: string }) {
  return (
    <div className={clsx('relative overflow-hidden rounded-lg bg-slate-200', className)}>
      <img src={p.previewUrl} alt="" className="size-full object-cover opacity-50" />
      <Loader2 className="absolute inset-0 m-auto size-6 animate-spin text-slate-700" aria-hidden />
    </div>
  );
}
