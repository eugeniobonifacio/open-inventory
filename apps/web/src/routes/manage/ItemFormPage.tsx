import { useEffect, useRef, useState, type FormEvent } from 'react';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Eye, Plus, Trash2, X } from 'lucide-react';
import type { Item, ItemInput } from '@open-inventory/shared';
import { ApiError } from '../../api/client';
import { keys, useDeleteItem, useItem, useSaveItem, useSuggestions } from '../../api/hooks';
import { uploadImage } from '../../api/images';
import { useQueryClient } from '@tanstack/react-query';
import {
  DraftPhotos,
  PhotoManager,
  revokeDrafts,
  type DraftPhoto,
} from '../../components/PhotoManager';
import { StockManager } from '../../components/StockPanel';
import { SupplierManager } from '../../components/ItemSuppliers';
import { DocumentManager } from '../../components/Documents';
import { TreeSelect } from '../../components/TreeSelect';
import { TagInput } from '../../components/Tags';
import { Button, EmptyState, Field, inputClass, PageHeader, Spinner } from '../../components/ui';
import { errorMessage } from '../../lib/errors';
import { useToast } from '../../lib/toast';
import { parseQty } from '../../lib/format';

const editRoute = getRouteApi('/manage/items/$id');

export function NewItemPage() {
  return <ItemForm key="new" />;
}

export function EditItemPage() {
  const { t } = useTranslation();
  const { id } = editRoute.useParams();
  const item = useItem(Number(id));
  if (item.isPending) return <Spinner />;
  if (item.isError) return <EmptyState>{t('item.notFound')}</EmptyState>;
  return (
    <>
      <ItemForm key={id} item={item.data} />
      {/* Outside the form: movements are recorded separately, each with its own reason. */}
      <section className="mt-8 space-y-3 border-t border-slate-200 pt-6">
        <h2 className="text-lg font-semibold">{t('stock.title')}</h2>
        <StockManager item={item.data} />
      </section>
      <section className="mt-8 space-y-3 border-t border-slate-200 pt-6">
        <h2 className="text-lg font-semibold">{t('nav.suppliers')}</h2>
        <SupplierManager item={item.data} />
      </section>
      <section className="mt-8 space-y-3 border-t border-slate-200 pt-6">
        <h2 className="text-lg font-semibold">{t('documents.title')}</h2>
        <DocumentManager item={item.data} />
      </section>
    </>
  );
}

interface FormState {
  name: string;
  sku: string;
  categoryId: number | null;
  locationId: number | null;
  unit: string;
  minStock: string;
  /** Creation only: quantity already on hand (becomes a stock-in). */
  initialQuantity: string;
  parameters: { key: string; value: string }[];
  tags: string[];
  description: string;
  notes: string;
}

const fromItem = (
  it: Item | undefined,
  defaultUnit: string,
  keep?: Partial<FormState>,
): FormState => ({
  name: it?.name ?? '',
  sku: it?.sku ?? '',
  categoryId: it?.category?.id ?? keep?.categoryId ?? null,
  locationId: it?.location?.id ?? keep?.locationId ?? null,
  unit: it?.unit ?? keep?.unit ?? defaultUnit,
  minStock: String(it?.minStock ?? 0),
  initialQuantity: '',
  parameters: it ? Object.entries(it.parameters).map(([key, value]) => ({ key, value })) : [],
  tags: it ? it.tags.map((tg) => tg.name) : [],
  description: it?.description ?? '',
  notes: it?.notes ?? '',
});

function toInput(f: FormState, defaultUnit: string): ItemInput {
  const parameters: Record<string, string> = {};
  for (const { key, value } of f.parameters) if (key.trim()) parameters[key.trim()] = value.trim();
  return {
    name: f.name,
    sku: f.sku,
    categoryId: f.categoryId,
    locationId: f.locationId,
    unit: f.unit.trim() || defaultUnit,
    minStock: parseQty(f.minStock) || 0,
    parameters,
    tags: f.tags,
    description: f.description,
    notes: f.notes,
  };
}

function ItemForm({ item }: { item?: Item }) {
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const save = useSaveItem();
  const del = useDeleteItem();
  const suggestions = useSuggestions();
  const [f, setF] = useState<FormState>(() => fromItem(item, t('units.default')));
  const [nameError, setNameError] = useState<string>();
  const qc = useQueryClient();
  // New part: the photos stay in memory until there is an id to attach them to.
  const [drafts, setDrafts] = useState<DraftPhoto[]>([]);
  const [uploading, setUploading] = useState(false);
  const draftsRef = useRef(drafts);
  useEffect(() => {
    draftsRef.current = drafts;
  }, [drafts]);
  useEffect(() => () => revokeDrafts(draftsRef.current), []);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));

  const submit = async (e: FormEvent, again = false) => {
    e.preventDefault();
    if (!f.name.trim()) return setNameError(t('form.required'));
    try {
      const data = item
        ? toInput(f, t('units.default'))
        : {
            ...toInput(f, t('units.default')),
            initialQuantity: parseQty(f.initialQuantity) || undefined,
            initialReason: parseQty(f.initialQuantity) > 0 ? t('stock.initialReason') : undefined,
          };
      const saved = await save.mutateAsync({ id: item?.id, data });
      if (!item && drafts.length > 0) await uploadDrafts(saved.id);
      toast(t('form.saved'));
      if (again) {
        // Same category/location/unit: handy for entering parts in a series.
        setF(
          fromItem(undefined, t('units.default'), {
            categoryId: f.categoryId,
            locationId: f.locationId,
            unit: f.unit,
          }),
        );
        if (item) void navigate({ to: '/manage/items/new' });
      } else if (!item) {
        void navigate({ to: '/manage/items/$id', params: { id: String(saved.id) }, replace: true });
      }
    } catch (err) {
      toast(errorMessage(t, err), 'error');
    }
  };

  const uploadDrafts = async (itemId: number) => {
    setUploading(true);
    let failed = 0;
    for (const d of drafts) {
      try {
        await uploadImage(itemId, d.file);
      } catch {
        failed++;
      }
    }
    revokeDrafts(drafts);
    setDrafts([]);
    setUploading(false);
    void qc.invalidateQueries({ queryKey: keys.items });
    if (failed) toast(t('photos.uploadFailed', { count: failed }), 'error');
  };

  const remove = async () => {
    if (!item || !window.confirm(t('item.confirmDelete', { name: item.name }))) return;
    try {
      await del.mutateAsync(item.id);
      toast(t('form.deleted'));
      void navigate({ to: '/manage' });
    } catch (err) {
      toast(errorMessage(t, err), 'error');
    }
  };

  const skuError =
    save.error instanceof ApiError && save.error.code === 'duplicate'
      ? t('errors.duplicateSku')
      : undefined;

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-5 pb-4">
      <PageHeader
        title={item ? t('item.edit') : t('item.new')}
        actions={
          item && (
            <Link
              to="/items/$id"
              params={{ id: String(item.id) }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-brand-700 hover:bg-brand-50"
            >
              <Eye className="size-4" aria-hidden />
              {t('item.view')}
            </Link>
          )
        }
      />

      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <Field label={t('item.name') + ' *'} error={nameError}>
          <input
            className={inputClass}
            value={f.name}
            onChange={(e) => {
              set('name', e.target.value);
              setNameError(undefined);
            }}
            // On touch devices no automatic keyboard: you often start from the photo.
            autoFocus={!item && window.matchMedia('(pointer: fine)').matches}
            autoComplete="off"
          />
        </Field>
        <Field label={t('item.sku')} hint={t('item.skuHint')} error={skuError}>
          <input
            className={inputClass}
            value={f.sku}
            onChange={(e) => set('sku', e.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
          />
        </Field>
      </div>

      {item ? (
        <PhotoManager itemId={item.id} images={item.images} />
      ) : (
        <DraftPhotos drafts={drafts} onChange={setDrafts} />
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('item.category')} group>
          <TreeSelect
            kind="categories"
            value={f.categoryId}
            onChange={(v) => set('categoryId', v)}
            allowCreate
            placeholder={t('item.noCategory')}
          />
        </Field>
        <Field label={t('item.location')} group>
          <TreeSelect
            kind="locations"
            value={f.locationId}
            onChange={(v) => set('locationId', v)}
            allowCreate
            placeholder={t('item.noLocation')}
          />
        </Field>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:max-w-xl">
        <Field label={t('item.unit')}>
          <input
            className={inputClass}
            value={f.unit}
            onChange={(e) => set('unit', e.target.value)}
            list="units"
          />
          <datalist id="units">
            {[
              ...new Set([
                ...(t('units.suggestions', { returnObjects: true }) as string[]),
                ...(suggestions.data?.units ?? []),
              ]),
            ].map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
        </Field>
        <Field label={t('item.minStock')} hint={t('item.minStockHint')}>
          <input
            className={inputClass}
            value={f.minStock}
            onChange={(e) => set('minStock', e.target.value)}
            inputMode="decimal"
          />
        </Field>
        {!item && (
          <Field label={t('item.initialQuantity')} hint={t('item.initialQuantityHint')}>
            <input
              className={inputClass}
              value={f.initialQuantity}
              onChange={(e) => set('initialQuantity', e.target.value)}
              inputMode="decimal"
              placeholder="0"
            />
          </Field>
        )}
      </div>

      <Field label={t('tags.title')} hint={t('tags.hint')} group>
        <TagInput value={f.tags} onChange={(v) => set('tags', v)} />
      </Field>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-700">{t('item.parameters')}</legend>
        <datalist id="param-keys">
          {suggestions.data?.parameterKeys.map((k) => (
            <option key={k} value={k} />
          ))}
        </datalist>
        {f.parameters.map((p, i) => (
          <div key={i} className="flex gap-2">
            <input
              className={inputClass}
              placeholder={t('item.paramKey')}
              value={p.key}
              list="param-keys"
              aria-label={t('item.paramKey')}
              onChange={(e) =>
                set(
                  'parameters',
                  f.parameters.map((x, j) => (j === i ? { ...x, key: e.target.value } : x)),
                )
              }
            />
            <input
              className={inputClass}
              placeholder={t('item.paramValue')}
              value={p.value}
              aria-label={t('item.paramValue')}
              onChange={(e) =>
                set(
                  'parameters',
                  f.parameters.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)),
                )
              }
            />
            <Button
              variant="ghost"
              aria-label={t('common.remove')}
              onClick={() =>
                set(
                  'parameters',
                  f.parameters.filter((_, j) => j !== i),
                )
              }
            >
              <X className="size-4" aria-hidden />
            </Button>
          </div>
        ))}
        <Button
          variant="ghost"
          onClick={() => set('parameters', [...f.parameters, { key: '', value: '' }])}
        >
          <Plus className="size-4" aria-hidden />
          {t('item.addParam')}
        </Button>
      </fieldset>

      <Field label={t('item.description')}>
        <textarea
          className={inputClass}
          rows={3}
          value={f.description}
          onChange={(e) => set('description', e.target.value)}
        />
      </Field>
      <Field label={t('item.notes')} hint={t('item.notesHint')}>
        <textarea
          className={inputClass}
          rows={2}
          value={f.notes}
          onChange={(e) => set('notes', e.target.value)}
        />
      </Field>

      {/* Actions: fixed bar above the bottom nav on smartphone */}
      <div className="sticky bottom-16 z-10 -mx-4 flex flex-wrap items-center gap-2 border-t border-slate-200 bg-slate-50/95 px-4 py-3 backdrop-blur md:bottom-0">
        <Button type="submit" variant="primary" loading={save.isPending || uploading}>
          {t('form.save')}
        </Button>
        <Button onClick={(e) => void submit(e, true)} disabled={save.isPending || uploading}>
          {t('form.saveAndNew')}
        </Button>
        {item && (
          <Button
            variant="danger"
            className="ml-auto"
            onClick={() => void remove()}
            loading={del.isPending}
          >
            <Trash2 className="size-4" aria-hidden />
            {t('common.delete')}
          </Button>
        )}
      </div>
    </form>
  );
}
