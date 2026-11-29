import { useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Download,
  ExternalLink,
  FileText,
  Link2,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import clsx from 'clsx';
import type { Item, ItemDocument } from '@open-inventory/shared';
import {
  useDeleteDocument,
  useDocumentFromUrl,
  useDocumentTypes,
  useUpdateDocument,
  useUploadDocument,
} from '../api/documents';
import { errorMessage } from '../lib/errors';
import { formatBytes } from '../lib/format';
import { useToast } from '../lib/toast';
import { Button, Field, inputClass } from './ui';

/** Una riga documento: anteprima, titolo, tipo, file. Identica nelle due modalità. */
function DocumentRow({ doc, actions }: { doc: ItemDocument; actions?: React.ReactNode }) {
  const { t, i18n } = useTranslation();
  const opensInBrowser = doc.mimeType === 'application/pdf' || doc.mimeType.startsWith('image/');
  return (
    <li className="flex items-center gap-3 px-3 py-2">
      <a
        href={doc.url}
        target="_blank"
        rel="noopener"
        className="flex min-w-0 flex-1 items-center gap-3"
        title={opensInBrowser ? t('documents.open') : t('documents.download')}
      >
        <div className="flex h-14 w-11 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-200 bg-slate-50">
          {doc.thumbUrl ? (
            <img
              src={doc.thumbUrl}
              alt=""
              className="size-full object-cover object-top"
              loading="lazy"
            />
          ) : (
            <FileText className="size-6 text-slate-400" aria-hidden />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2">
            <span className="font-medium break-words">{doc.title}</span>
            {doc.docType && (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
                {doc.docType}
              </span>
            )}
          </div>
          <div className="truncate text-xs text-slate-500">
            {doc.fileName && doc.fileName !== doc.title && `${doc.fileName} · `}
            {formatBytes(doc.size, i18n.language)}
          </div>
        </div>
        {opensInBrowser ? (
          <ExternalLink className="size-4 shrink-0 text-slate-400" aria-hidden />
        ) : (
          <Download className="size-4 shrink-0 text-slate-400" aria-hidden />
        )}
      </a>
      {actions}
    </li>
  );
}

/** Documenti del componente, sola lettura (Consulta). */
export function DocumentList({ item }: { item: Item }) {
  const { t } = useTranslation();
  if (item.documents.length === 0) return null;
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold text-slate-500 uppercase">
        {t('documents.title')}
      </h2>
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white text-sm">
        {item.documents.map((d) => (
          <DocumentRow key={d.id} doc={d} />
        ))}
      </ul>
    </section>
  );
}

function TypeInput({
  value,
  onChange,
  id,
}: {
  value: string;
  onChange: (v: string) => void;
  id: string;
}) {
  const { t } = useTranslation();
  const types = useDocumentTypes();
  const suggested = t('documents.typeSuggestions', { returnObjects: true }) as string[];
  const options = [...new Set([...suggested, ...(types.data ?? [])])];
  return (
    <>
      <input
        className={inputClass}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        list={id}
        placeholder={t('documents.typePlaceholder')}
      />
      <datalist id={id}>
        {options.map((o) => (
          <option key={o} value={o} />
        ))}
      </datalist>
    </>
  );
}

/** Documenti in Gestione: carica da file o da URL, rinomina, elimina. */
export function DocumentManager({ item }: { item: Item }) {
  const { t } = useTranslation();
  const toast = useToast();
  const del = useDeleteDocument(item.id);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);

  const remove = (d: ItemDocument) => {
    if (!window.confirm(t('documents.confirmDelete', { title: d.title }))) return;
    del.mutate(d.id, { onError: (err) => toast(errorMessage(t, err), 'error') });
  };

  return (
    <section className="space-y-3">
      {item.documents.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white text-sm">
          {item.documents.map((d) =>
            editing === d.id ? (
              <li key={d.id} className="bg-manage-50 p-3">
                <EditForm item={item} doc={d} onDone={() => setEditing(null)} />
              </li>
            ) : (
              <DocumentRow
                key={d.id}
                doc={d}
                actions={
                  <div className="flex shrink-0">
                    <Button
                      variant="ghost"
                      onClick={() => setEditing(d.id)}
                      aria-label={t('common.edit')}
                    >
                      <Pencil className="size-4" aria-hidden />
                    </Button>
                    <Button
                      variant="ghost"
                      className="text-red-600"
                      onClick={() => remove(d)}
                      aria-label={t('common.delete')}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </div>
                }
              />
            ),
          )}
        </ul>
      )}
      {adding ? (
        <AddForm item={item} onDone={() => setAdding(false)} />
      ) : (
        <Button onClick={() => setAdding(true)}>
          <Plus className="size-4" aria-hidden />
          {t('documents.add')}
        </Button>
      )}
    </section>
  );
}

function AddForm({ item, onDone }: { item: Item; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const upload = useUploadDocument(item.id);
  const fromUrl = useDocumentFromUrl(item.id);
  const [source, setSource] = useState<'file' | 'url'>('file');
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [docType, setDocType] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const pending = upload.isPending || fromUrl.isPending;
  const error = upload.error ?? fromUrl.error;
  const canSubmit = source === 'file' ? file !== null : /^https?:\/\//i.test(url.trim());

  const submit = (e: FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!canSubmit) return;
    const onSuccess = (d: ItemDocument) => {
      toast(t('documents.added', { title: d.title }));
      onDone();
    };
    if (source === 'file' && file) upload.mutate({ file, title, docType }, { onSuccess });
    else fromUrl.mutate({ url: url.trim(), title, docType }, { onSuccess });
  };

  return (
    <form
      onSubmit={submit}
      className="space-y-3 rounded-xl border border-slate-200 bg-manage-50 p-3"
    >
      <div
        role="radiogroup"
        aria-label={t('documents.source')}
        className="grid grid-cols-2 gap-1 rounded-lg bg-white p-1"
      >
        {(
          [
            ['file', Upload, t('documents.fromFile')],
            ['url', Link2, t('documents.fromUrl')],
          ] as const
        ).map(([key, Icon, label]) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={source === key}
            onClick={() => setSource(key)}
            className={clsx(
              'flex items-center justify-center gap-1.5 rounded-md py-2 text-sm font-medium',
              source === key ? 'bg-manage-100 text-manage-700' : 'text-slate-600',
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </button>
        ))}
      </div>

      {source === 'file' ? (
        <div>
          <input
            ref={fileRef}
            type="file"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              setFile(f);
              // Titolo proposto: il nome del file senza estensione.
              if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, ''));
            }}
          />
          <Button onClick={() => fileRef.current?.click()} className="w-full">
            <Upload className="size-4" aria-hidden />
            {file ? file.name : t('documents.chooseFile')}
          </Button>
        </div>
      ) : (
        <Field label={t('documents.url')} hint={t('documents.urlHint')}>
          <input
            className={inputClass}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            type="url"
            inputMode="url"
            placeholder="https://…/datasheet.pdf"
          />
        </Field>
      )}

      <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
        <Field label={t('documents.docTitle')}>
          <input
            className={inputClass}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('documents.titlePlaceholder')}
          />
        </Field>
        <Field label={t('documents.type')}>
          <TypeInput value={docType} onChange={setDocType} id={`doc-types-new-${item.id}`} />
        </Field>
      </div>

      {error && <p className="text-sm text-red-600">{errorMessage(t, error)}</p>}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" loading={pending} disabled={!canSubmit}>
          {source === 'url' ? t('documents.import') : t('documents.upload')}
        </Button>
        <Button onClick={onDone} disabled={pending}>
          {t('common.cancel')}
        </Button>
      </div>
    </form>
  );
}

function EditForm({ item, doc, onDone }: { item: Item; doc: ItemDocument; onDone: () => void }) {
  const { t } = useTranslation();
  const update = useUpdateDocument(item.id);
  const [title, setTitle] = useState(doc.title);
  const [docType, setDocType] = useState(doc.docType ?? '');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    update.mutate({ id: doc.id, data: { title, docType } }, { onSuccess: onDone });
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
        <Field label={t('documents.docTitle')}>
          <input
            className={inputClass}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            autoFocus
          />
        </Field>
        <Field label={t('documents.type')}>
          <TypeInput value={docType} onChange={setDocType} id={`doc-types-${doc.id}`} />
        </Field>
      </div>
      {doc.sourceUrl && (
        <a
          href={doc.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="block truncate text-xs text-brand-700 hover:underline"
        >
          {t('documents.source')}: {doc.sourceUrl}
        </a>
      )}
      {update.isError && <p className="text-sm text-red-600">{errorMessage(t, update.error)}</p>}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" loading={update.isPending}>
          {t('form.save')}
        </Button>
        <Button onClick={onDone}>{t('common.cancel')}</Button>
      </div>
    </form>
  );
}
