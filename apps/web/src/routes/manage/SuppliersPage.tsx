import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ExternalLink, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { Supplier } from '@open-inventory/shared';
import { useDeleteSupplier, useSaveSupplier, useSuppliers } from '../../api/suppliers';
import { Button, EmptyState, inputClass, PageHeader, Spinner } from '../../components/ui';
import { errorMessage } from '../../lib/errors';
import { useToast } from '../../lib/toast';

/** Anagrafica fornitori (Gestione). */
export function SuppliersPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const suppliers = useSuppliers();
  const save = useSaveSupplier();
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<number | null>(null);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await save.mutateAsync({ data: { name } });
      setName('');
    } catch (err) {
      toast(errorMessage(t, err), 'error');
    }
  };

  return (
    <section>
      <PageHeader title={t('nav.suppliers')}>
        <p className="mt-1 text-sm text-slate-500">{t('suppliers.intro')}</p>
      </PageHeader>

      <form onSubmit={(e) => void add(e)} className="mb-4 flex gap-2">
        <input
          className={inputClass}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('suppliers.namePlaceholder')}
          aria-label={t('suppliers.new')}
        />
        <Button type="submit" variant="primary" loading={save.isPending} disabled={!name.trim()}>
          <Plus className="size-4" aria-hidden />
          <span className="sr-only sm:not-sr-only">{t('tree.add')}</span>
        </Button>
      </form>

      {suppliers.isPending ? (
        <Spinner />
      ) : suppliers.isError ? (
        <EmptyState>{t('errors.generic')}</EmptyState>
      ) : suppliers.data.length === 0 ? (
        <EmptyState>{t('suppliers.empty')}</EmptyState>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {suppliers.data.map((s) =>
            editing === s.id ? (
              <EditRow key={s.id} supplier={s} onDone={() => setEditing(null)} />
            ) : (
              <Row key={s.id} supplier={s} onEdit={() => setEditing(s.id)} />
            ),
          )}
        </ul>
      )}
    </section>
  );
}

function Row({ supplier, onEdit }: { supplier: Supplier; onEdit: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const del = useDeleteSupplier();
  const remove = () => {
    if (!window.confirm(t('suppliers.confirmDelete', { name: supplier.name }))) return;
    del.mutate(supplier.id, { onError: (err) => toast(errorMessage(t, err), 'error') });
  };
  return (
    <li className="flex items-center gap-1 py-1.5 pr-1.5 pl-3">
      <div className="min-w-0 flex-1 py-1">
        <span className="font-medium">{supplier.name}</span>
        {supplier.itemCount > 0 && (
          <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
            {t('search.count', { count: supplier.itemCount })}
          </span>
        )}
        {supplier.website && (
          <a
            href={supplier.website}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 truncate text-xs text-brand-700 hover:underline"
          >
            <ExternalLink className="size-3" aria-hidden />
            {supplier.website.replace(/^https?:\/\//, '')}
          </a>
        )}
        {supplier.notes && (
          <span className="block truncate text-xs text-slate-500">{supplier.notes}</span>
        )}
      </div>
      <Button variant="ghost" onClick={onEdit} aria-label={t('common.edit')}>
        <Pencil className="size-4" aria-hidden />
      </Button>
      <Button
        variant="ghost"
        className="text-red-600"
        onClick={remove}
        loading={del.isPending}
        aria-label={t('common.delete')}
      >
        {!del.isPending && <Trash2 className="size-4" aria-hidden />}
      </Button>
    </li>
  );
}

function EditRow({ supplier, onDone }: { supplier: Supplier; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const save = useSaveSupplier();
  const [name, setName] = useState(supplier.name);
  const [website, setWebsite] = useState(supplier.website ?? '');
  const [notes, setNotes] = useState(supplier.notes ?? '');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await save.mutateAsync({ id: supplier.id, data: { name, website, notes } });
      onDone();
    } catch (err) {
      toast(errorMessage(t, err), 'error');
    }
  };

  return (
    <li className="bg-manage-50 p-3">
      <form onSubmit={(e) => void submit(e)} className="space-y-2">
        <input
          className={inputClass}
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label={t('suppliers.name')}
          autoFocus
        />
        <input
          className={inputClass}
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
          placeholder="https://…"
          type="url"
          inputMode="url"
          aria-label={t('suppliers.website')}
        />
        <input
          className={inputClass}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={t('item.notes')}
          aria-label={t('item.notes')}
        />
        <div className="flex gap-2">
          <Button type="submit" variant="primary" loading={save.isPending} disabled={!name.trim()}>
            <Check className="size-4" aria-hidden />
            {t('form.save')}
          </Button>
          <Button onClick={onDone}>
            <X className="size-4" aria-hidden />
            {t('common.cancel')}
          </Button>
        </div>
      </form>
    </li>
  );
}
