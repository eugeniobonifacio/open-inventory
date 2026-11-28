import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react';
import type { Item, ItemSupplier } from '@open-inventory/shared';
import { useDeleteItemSupplier, useSaveItemSupplier } from '../api/suppliers';
import { errorMessage } from '../lib/errors';
import { formatDay } from '../lib/format';
import { useFormatPrice } from '../lib/usePrice';
import { useToast } from '../lib/toast';
import { SupplierPicker } from './SupplierPicker';
import { Button, Field, inputClass } from './ui';

/** Una riga fornitore: nome, codice, link esterno, ultimo prezzo. Identica nelle due modalità. */
function SupplierRow({ link, actions }: { link: ItemSupplier; actions?: React.ReactNode }) {
  const { t, i18n } = useTranslation();
  const price = useFormatPrice();
  const href = link.url ?? link.supplier.website;
  return (
    <li className="flex items-start gap-3 px-3 py-2 text-sm">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2">
          <span className="font-medium">{link.supplier.name}</span>
          {link.supplierSku && (
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
              {link.supplierSku}
            </code>
          )}
          {href && (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-brand-700 hover:underline"
              aria-label={t('suppliers.openPage', { name: link.supplier.name })}
            >
              <ExternalLink className="size-3.5" aria-hidden />
              <span className="text-xs">
                {link.url ? t('suppliers.productPage') : t('suppliers.website')}
              </span>
            </a>
          )}
        </div>
        {link.lastPrice && (
          <div className="text-xs text-slate-500">
            {t('suppliers.lastPrice')}:{' '}
            <span className="font-semibold text-slate-700">{price(link.lastPrice.unitPrice)}</span>
            {' · '}
            {formatDay(link.lastPrice.date, i18n.language)}
          </div>
        )}
      </div>
      {actions}
    </li>
  );
}

/** Fornitori del componente, sola lettura (Consulta). */
export function SupplierList({ item }: { item: Item }) {
  const { t } = useTranslation();
  if (item.suppliers.length === 0) return null;
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold text-slate-500 uppercase">{t('nav.suppliers')}</h2>
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
        {item.suppliers.map((l) => (
          <SupplierRow key={l.id} link={l} />
        ))}
      </ul>
    </section>
  );
}

/** Fornitori del componente in Gestione: collega, modifica codice/link, scollega. */
export function SupplierManager({ item }: { item: Item }) {
  const { t } = useTranslation();
  const toast = useToast();
  const del = useDeleteItemSupplier(item.id);
  const [editing, setEditing] = useState<ItemSupplier | 'new' | null>(null);

  const remove = (l: ItemSupplier) => {
    if (!window.confirm(t('suppliers.confirmUnlink', { name: l.supplier.name }))) return;
    del.mutate(l.id, { onError: (err) => toast(errorMessage(t, err), 'error') });
  };

  return (
    <section className="space-y-3">
      {item.suppliers.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {item.suppliers.map((l) =>
            editing !== 'new' && editing?.id === l.id ? (
              <li key={l.id} className="bg-manage-50 p-3">
                <LinkForm item={item} link={l} onDone={() => setEditing(null)} />
              </li>
            ) : (
              <SupplierRow
                key={l.id}
                link={l}
                actions={
                  <div className="flex shrink-0">
                    <Button
                      variant="ghost"
                      onClick={() => setEditing(l)}
                      aria-label={t('common.edit')}
                    >
                      <Pencil className="size-4" aria-hidden />
                    </Button>
                    <Button
                      variant="ghost"
                      className="text-red-600"
                      onClick={() => remove(l)}
                      aria-label={t('suppliers.unlink')}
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
      {editing === 'new' ? (
        <div className="rounded-xl border border-slate-200 bg-manage-50 p-3">
          <LinkForm item={item} onDone={() => setEditing(null)} />
        </div>
      ) : (
        <Button onClick={() => setEditing('new')}>
          <Plus className="size-4" aria-hidden />
          {t('suppliers.link')}
        </Button>
      )}
    </section>
  );
}

function LinkForm({ item, link, onDone }: { item: Item; link?: ItemSupplier; onDone: () => void }) {
  const { t } = useTranslation();
  const save = useSaveItemSupplier(item.id);
  const [supplierId, setSupplierId] = useState<number | null>(link?.supplier.id ?? null);
  const [sku, setSku] = useState(link?.supplierSku ?? '');
  const [url, setUrl] = useState(link?.url ?? '');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!supplierId) return;
    save.mutate(
      { id: link?.id, data: { supplierId, supplierSku: sku, url } },
      { onSuccess: onDone },
    );
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label={t('suppliers.supplier') + ' *'} group>
        <SupplierPicker
          value={supplierId}
          onChange={setSupplierId}
          emptyLabel={t('suppliers.choose')}
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
        <Field label={t('suppliers.sku')}>
          <input
            className={inputClass}
            value={sku}
            onChange={(e) => setSku(e.target.value)}
            placeholder="C6186"
            autoCapitalize="characters"
          />
        </Field>
        <Field label={t('suppliers.url')}>
          <input
            className={inputClass}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            type="url"
            inputMode="url"
            placeholder="https://…"
          />
        </Field>
      </div>
      {save.isError && <p className="text-sm text-red-600">{errorMessage(t, save.error)}</p>}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" loading={save.isPending} disabled={!supplierId}>
          {t('form.save')}
        </Button>
        <Button onClick={onDone}>{t('common.cancel')}</Button>
      </div>
    </form>
  );
}
