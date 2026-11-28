import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Camera, ImagePlus } from 'lucide-react';
import clsx from 'clsx';
import { imageFilesFrom } from '../lib/image';

interface Props {
  onFiles: (files: File[]) => void;
  /** Stile per la Consulta (verde) o la Gestione (ambra). */
  tone?: 'browse' | 'manage';
  disabled?: boolean;
}

/**
 * Due ingressi: "Scatta" apre direttamente la fotocamera posteriore sullo smartphone
 * (capture="environment", funziona anche in HTTP), "Scegli" apre galleria/file, anche multipli.
 */
export function PhotoPicker({ onFiles, tone = 'manage', disabled }: Props) {
  const { t } = useTranslation();
  const cameraRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef<HTMLInputElement>(null);

  const handle = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = imageFilesFrom(e.target.files);
    e.target.value = ''; // permette di riselezionare lo stesso file
    if (files.length) onFiles(files);
  };

  const btn = clsx(
    'inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50 sm:flex-none',
    tone === 'manage'
      ? 'bg-manage-700 text-white hover:bg-manage-700/90'
      : 'bg-brand-700 text-white hover:bg-brand-600',
  );

  return (
    <div className="relative flex gap-2">
      <button
        type="button"
        className={btn}
        disabled={disabled}
        onClick={() => cameraRef.current?.click()}
      >
        <Camera className="size-5" aria-hidden />
        {t('photos.take')}
      </button>
      <button
        type="button"
        className={clsx(btn, '!bg-white !text-slate-700 ring-1 ring-slate-300 hover:!bg-slate-50')}
        disabled={disabled}
        onClick={() => filesRef.current?.click()}
      >
        <ImagePlus className="size-5" aria-hidden />
        {t('photos.choose')}
      </button>
      {/* Invisibili ma non display:none: più affidabile su alcuni browser mobili (Firefox Android). */}
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={handle}
      />
      <input
        ref={filesRef}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={handle}
      />
    </div>
  );
}
