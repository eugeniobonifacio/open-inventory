import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react';
import type { ItemImage } from '@open-inventory/shared';

interface Props {
  images: ItemImage[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
}

/** Visualizzatore a schermo intero: frecce/tastiera su desktop, swipe su smartphone. */
export function Lightbox({ images, index, onIndex, onClose }: Props) {
  const { t } = useTranslation();
  const img = images[index];
  const startX = useRef<number | null>(null);
  const go = (delta: number) => onIndex((index + delta + images.length) % images.length);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') onIndex((index + 1) % images.length);
      else if (e.key === 'ArrowLeft') onIndex((index - 1 + images.length) % images.length);
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [index, images.length, onIndex, onClose]);

  if (!img) return null;
  const many = images.length > 1;

  return createPortal(
    <div
      role="dialog"
      aria-modal
      aria-label={t('photos.viewer')}
      className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white"
      onPointerDown={(e) => (startX.current = e.clientX)}
      onPointerUp={(e) => {
        if (startX.current === null || !many) return;
        const dx = e.clientX - startX.current;
        startX.current = null;
        if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
      }}
    >
      <div className="flex items-center justify-between p-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <span className="px-2 text-sm text-white/70">
          {many && `${index + 1} / ${images.length}`}
        </span>
        <div className="flex gap-1">
          <a
            href={img.urls.full}
            download
            className="rounded-full p-2.5 hover:bg-white/10"
            aria-label={t('photos.download')}
            title={t('photos.download')}
          >
            <Download className="size-5" aria-hidden />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2.5 hover:bg-white/10"
            aria-label={t('common.close')}
          >
            <X className="size-6" aria-hidden />
          </button>
        </div>
      </div>
      <div
        className="relative flex min-h-0 flex-1 items-center justify-center p-2"
        onClick={(e) => e.target === e.currentTarget && onClose()}
      >
        <img
          key={img.id}
          src={img.urls.full}
          alt=""
          className="max-h-full max-w-full object-contain select-none"
          draggable={false}
          style={{
            backgroundImage: `url(${img.urls.medium})`,
            backgroundSize: 'contain',
            backgroundRepeat: 'no-repeat',
            backgroundPosition: 'center',
          }}
        />
        {many && (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              className="absolute left-2 hidden rounded-full bg-black/40 p-2 hover:bg-black/60 md:block"
              aria-label={t('photos.prev')}
            >
              <ChevronLeft className="size-7" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              className="absolute right-2 hidden rounded-full bg-black/40 p-2 hover:bg-black/60 md:block"
              aria-label={t('photos.next')}
            >
              <ChevronRight className="size-7" aria-hidden />
            </button>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
