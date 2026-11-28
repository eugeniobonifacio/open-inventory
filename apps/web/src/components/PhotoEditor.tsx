import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import ReactCrop, {
  centerCrop,
  makeAspectCrop,
  type PercentCrop as RicPercentCrop,
} from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { Check, Loader2, RotateCcw, RotateCw, X } from 'lucide-react';
import clsx from 'clsx';
import { cropCanvas, loadImage, rotate, rotatedCanvas, toPixels, type Rotation } from '../lib/crop';

/** 'original' = proporzioni della foto (dopo l'eventuale rotazione). */
type Aspect = 'free' | 'original' | number;
const ASPECTS: { key: string; value: Aspect }[] = [
  { key: 'free', value: 'free' },
  { key: 'original', value: 'original' },
  { key: '1:1', value: 1 },
  { key: '4:3', value: 4 / 3 },
  { key: '3:4', value: 3 / 4 },
];

const FULL: RicPercentCrop = { unit: '%', x: 0, y: 0, width: 100, height: 100 };

interface Props {
  /** URL dell'immagine da modificare (stessa origine o blob:). */
  src: string;
  onCancel: () => void;
  /** Riceve il JPEG risultante; l'editor resta aperto finché la promessa non si risolve. */
  onSave: (blob: Blob) => Promise<void>;
}

/** Ritaglio libero o a proporzioni fisse + rotazione a 90°, a tutto schermo e usabile col dito. */
export function PhotoEditor({ src, onCancel, onSave }: Props) {
  const { t } = useTranslation();
  const [source, setSource] = useState<HTMLImageElement | null>(null);
  const [rotation, setRotation] = useState<Rotation>(0);
  const [preview, setPreview] = useState<{ url: string; canvas: HTMLCanvasElement } | null>(null);
  const [crop, setCrop] = useState<RicPercentCrop>(FULL);
  const [aspect, setAspect] = useState<Aspect>('free');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    loadImage(src).then(
      (img) => alive && setSource(img),
      () => alive && setError(true),
    );
    return () => {
      alive = false;
    };
  }, [src]);

  // Anteprima ruotata: è su questa che si disegna il ritaglio.
  useEffect(() => {
    if (!source) return;
    let alive = true;
    let url: string | null = null;
    const canvas = rotatedCanvas(source, rotation);
    canvas.toBlob(
      (b) => {
        if (!b || !alive) return;
        url = URL.createObjectURL(b);
        setPreview({ url, canvas });
      },
      'image/jpeg',
      0.92,
    );
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [source, rotation]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !saving && onCancel();
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [onCancel, saving]);

  const ratioOf = (a: Aspect): number | undefined =>
    a === 'free'
      ? undefined
      : a === 'original'
        ? preview
          ? preview.canvas.width / preview.canvas.height
          : undefined
        : a;

  const applyAspect = (a: Aspect) => {
    setAspect(a);
    const ratio = ratioOf(a);
    // Libero e Originale partono dall'immagine intera (che ha già le proporzioni originali).
    if (a === 'free' || a === 'original' || !ratio || !preview) return setCrop(FULL);
    const { width, height } = preview.canvas;
    setCrop(
      centerCrop(makeAspectCrop({ unit: '%', width: 90 }, ratio, width, height), width, height),
    );
  };

  const turn = (dir: 1 | -1) => {
    setRotation((r) => rotate(r, dir));
    setCrop(FULL);
    // "Originale" segue la rotazione; le proporzioni fisse si azzerano.
    if (aspect !== 'original') setAspect('free');
  };

  const save = async () => {
    if (!preview) return;
    setSaving(true);
    try {
      const { canvas } = preview;
      await onSave(await cropCanvas(canvas, toPixels(crop, canvas.width, canvas.height)));
    } finally {
      setSaving(false);
    }
  };

  const unchanged =
    rotation === 0 && crop.x === 0 && crop.y === 0 && crop.width === 100 && crop.height === 100;

  return createPortal(
    <div
      role="dialog"
      aria-modal
      aria-label={t('editor.title')}
      className="fixed inset-0 z-50 flex flex-col bg-slate-950 text-white"
    >
      <div className="flex items-center justify-between gap-2 p-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="rounded-full p-2.5 hover:bg-white/10"
          aria-label={t('common.cancel')}
        >
          <X className="size-6" aria-hidden />
        </button>
        <span className="text-sm font-medium">{t('editor.title')}</span>
        <button
          type="button"
          onClick={() => void save()}
          disabled={!preview || saving || unchanged}
          className="inline-flex items-center gap-1.5 rounded-full bg-manage-500 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-40"
        >
          {saving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Check className="size-4" aria-hidden />
          )}
          {t('editor.apply')}
        </button>
      </div>

      <div className="flex min-h-0 flex-1 items-center justify-center p-4">
        {error ? (
          <p className="text-sm text-white/70">{t('errors.generic')}</p>
        ) : !preview ? (
          <Loader2 className="size-8 animate-spin text-white/60" aria-hidden />
        ) : (
          <ReactCrop
            crop={crop}
            onChange={(_px, pc) => setCrop(pc)}
            aspect={ratioOf(aspect)}
            keepSelection
            ruleOfThirds
            className="max-h-full"
          >
            <img
              src={preview.url}
              alt=""
              className="max-h-[calc(100dvh-12rem)] max-w-full object-contain"
              draggable={false}
            />
          </ReactCrop>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <ToolBtn
          label={t('editor.rotateLeft')}
          onClick={() => turn(-1)}
          disabled={!preview || saving}
        >
          <RotateCcw className="size-5" aria-hidden />
        </ToolBtn>
        <ToolBtn
          label={t('editor.rotateRight')}
          onClick={() => turn(1)}
          disabled={!preview || saving}
        >
          <RotateCw className="size-5" aria-hidden />
        </ToolBtn>
        <span className="mx-1 h-6 w-px bg-white/20" aria-hidden />
        {ASPECTS.map((a) => (
          <button
            key={a.key}
            type="button"
            disabled={!preview || saving}
            onClick={() => applyAspect(a.value)}
            aria-pressed={aspect === a.value}
            className={clsx(
              'rounded-full px-3 py-1.5 text-sm',
              aspect === a.value ? 'bg-white text-slate-900' : 'bg-white/10 hover:bg-white/20',
            )}
          >
            {a.key === 'free' || a.key === 'original' ? t(`editor.${a.key}`) : a.key}
          </button>
        ))}
      </div>
    </div>,
    document.body,
  );
}

function ToolBtn({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="rounded-full bg-white/10 p-2.5 hover:bg-white/20 disabled:opacity-40"
    >
      {children}
    </button>
  );
}
