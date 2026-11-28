import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  ClipboardCheck,
  Plus,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import clsx from 'clsx';
import { Link } from '@tanstack/react-router';
import { useMode } from './mode';
import {
  today,
  type Item,
  type ItemSummary,
  type Movement,
  type MovementType,
} from '@open-inventory/shared';
import { useAddMovement, useDeleteMovement, useMovements, useUpdateMovement } from '../api/stock';
import { errorMessage } from '../lib/errors';
import { formatDay, formatQty, parseQty } from '../lib/format';
import { useToast } from '../lib/toast';
import { useCurrency, useFormatPrice } from '../lib/usePrice';
import { useItem } from '../api/hooks';
import { ItemPicker } from './ItemPicker';
import { Sheet } from './Sheet';
import { SupplierPicker } from './SupplierPicker';
import { TreeSelect } from './TreeSelect';
import { Button, Field, inputClass, PathText } from './ui';

/** Giacenza in sola lettura: totale e righe per ubicazione. Usata in Consulta e in Gestione. */
export function StockSummary({ item, actions }: { item: Item; actions?: React.ReactNode }) {
  const { t, i18n } = useTranslation();
  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between gap-3 p-3">
        <div>
          <div className="text-xs text-slate-500">{t('stock.title')}</div>
          <div className={clsx('text-2xl font-semibold', item.lowStock && 'text-red-600')}>
            {formatQty(item.stock, i18n.language)}{' '}
            <span className="text-base font-normal text-slate-500">{item.unit}</span>
          </div>
          {item.lowStock ? (
            <div className="mt-0.5 flex items-center gap-1 text-xs font-medium text-red-600">
              <TriangleAlert className="size-3.5" aria-hidden />
              {t('stock.belowMin', {
                min: `${formatQty(item.minStock, i18n.language)} ${item.unit}`,
              })}
            </div>
          ) : (
            item.minStock > 0 && (
              <div className="mt-0.5 text-xs text-slate-500">
                {t('item.minStock')}: {formatQty(item.minStock, i18n.language)} {item.unit}
              </div>
            )
          )}
        </div>
        {actions}
      </div>
      {item.stockByLocation.length > 0 && (
        <ul className="divide-y divide-slate-100 border-t border-slate-100">
          {item.stockByLocation.map((l) => (
            <li
              key={l.location?.id ?? 'none'}
              className="flex items-center gap-3 px-3 py-2 text-sm"
            >
              <span className="min-w-0 flex-1">
                {l.location ? (
                  <PathText path={l.location.path} />
                ) : (
                  <em className="text-slate-500">{t('item.noLocation')}</em>
                )}
              </span>
              <span className="font-semibold tabular-nums">
                {formatQty(l.quantity, i18n.language)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Gestione della giacenza: ogni variazione è un movimento con motivo; i movimenti si correggono o eliminano. */
export function StockManager({ item }: { item: Item }) {
  const { t } = useTranslation();
  const [dialog, setDialog] = useState<Movement | 'new' | null>(null);
  return (
    <section className="space-y-3">
      <StockSummary
        item={item}
        actions={
          <Button variant="primary" onClick={() => setDialog('new')}>
            <Plus className="size-4" aria-hidden />
            {t('stock.newMovement')}
          </Button>
        }
      />
      <MovementHistory item={item} onSelect={setDialog} />
      {dialog && (
        <MovementDialog
          item={item}
          movement={dialog === 'new' ? undefined : dialog}
          onClose={() => setDialog(null)}
        />
      )}
    </section>
  );
}

const TYPES: { type: MovementType; icon: typeof Plus }[] = [
  { type: 'in', icon: ArrowDownToLine },
  { type: 'out', icon: ArrowUpFromLine },
  { type: 'adjust', icon: ClipboardCheck },
];

/**
 * Nuovo movimento, oppure modifica/eliminazione di uno esistente (`movement`).
 * Senza `item` (elenco Movimenti): si sceglie il componente nel pannello e si può registrare in serie
 * ("Registra e continua" mantiene tipo, data, motivo e fornitore).
 */
export function MovementDialog({
  item: fixedItem,
  movement,
  onClose,
}: {
  item?: Item;
  movement?: Movement;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const add = useAddMovement();
  const update = useUpdateMovement();
  const del = useDeleteMovement();
  const editing = movement !== undefined;
  const batch = !fixedItem;

  // Componente scelto nel pannello (solo in serie). Il riepilogo basta per proporre l'ubicazione;
  // il componente completo serve per giacenze e ultimo prezzo.
  const [picked, setPicked] = useState<ItemSummary | null>(null);
  const loaded = useItem(batch && picked ? picked.id : null);
  const item = fixedItem ?? (picked && loaded.data?.id === picked.id ? loaded.data : undefined);

  const [type, setType] = useState<MovementType>(movement?.type ?? 'in');
  const [locationId, setLocationId] = useState<number | null>(
    editing
      ? (movement.location?.id ?? null)
      : fixedItem
        ? (fixedItem.stockByLocation[0]?.location?.id ?? fixedItem.location?.id ?? null)
        : null,
  );
  const [qty, setQty] = useState(editing ? String(Math.abs(movement.delta)).replace('.', ',') : '');
  const [reason, setReason] = useState(movement?.note ?? '');
  // Data effettiva (es. d'acquisto): proposta oggi, modificabile.
  const [date, setDate] = useState(movement?.date ?? today());
  // Solo per i carichi. Nuovo carico: si propone il fornitore dell'ultimo prezzo pagato.
  const [supplierId, setSupplierId] = useState<number | null>(
    editing ? (movement.supplier?.id ?? null) : (fixedItem?.lastPrice?.supplier?.id ?? null),
  );
  const [price, setPrice] = useState(
    movement?.unitPrice != null ? String(movement.unitPrice).replace('.', ',') : '',
  );
  const [registered, setRegistered] = useState<string[]>([]);
  const currency = useCurrency();
  const unit = item?.unit ?? picked?.unit ?? '';

  const pick = (it: ItemSummary | null) => {
    setPicked(it);
    // Ubicazione proposta: quella principale del componente.
    if (it) setLocationId(it.location?.id ?? null);
  };

  // Un inventario esistente: la variazione dipendeva dalla giacenza di allora, si corregge solo il motivo.
  const onlyReason = editing && type === 'adjust';
  const here =
    item?.stockByLocation.find((l) => (l.location?.id ?? null) === locationId)?.quantity ?? 0;
  // Modificando un prelievo, la sua quantità torna disponibile nella sua ubicazione.
  const available =
    editing && type === 'out' && (movement.location?.id ?? null) === locationId
      ? here + Math.abs(movement.delta)
      : here;
  const quantity = parseQty(qty);
  const invalidQty =
    !onlyReason &&
    (!Number.isFinite(quantity) || quantity < 0 || (type !== 'adjust' && quantity === 0));
  const tooMuch = !onlyReason && type === 'out' && quantity > available;
  const unitPrice = type === 'in' && price.trim() ? parseQty(price) : null;
  const invalidPrice = unitPrice !== null && (!Number.isFinite(unitPrice) || unitPrice < 0);
  const canSubmit =
    item !== undefined &&
    !invalidQty &&
    !tooMuch &&
    !invalidPrice &&
    reason.trim() !== '' &&
    /^\d{4}-\d{2}-\d{2}$/.test(date);
  const pending = add.isPending || update.isPending;
  const error = add.error ?? update.error ?? del.error;

  const done = (msg: string) => {
    toast(msg);
    onClose();
  };

  const save = (again: boolean) => {
    if (!canSubmit || !item) return;
    const supplier = type === 'in' ? supplierId : null;
    if (editing) {
      update.mutate(
        {
          itemId: item.id,
          id: movement.id,
          data: {
            quantity: onlyReason ? undefined : quantity,
            locationId: onlyReason ? undefined : locationId,
            note: reason,
            date,
            supplierId: supplier,
            unitPrice,
          },
        },
        { onSuccess: () => done(t('stock.updated')) },
      );
      return;
    }
    add.mutate(
      {
        itemId: item.id,
        data: { type, quantity, locationId, note: reason, date, supplierId: supplier, unitPrice },
      },
      {
        onSuccess: (res) => {
          const m = res.movement!;
          const sign = m.delta > 0 ? '+' : '−';
          const summary = `${sign}${formatQty(Math.abs(m.delta), i18n.language)} ${item.unit}`;
          if (!again) return done(`${summary} · ${item.name}`);
          // In serie: si azzera solo ciò che cambia da un componente all'altro.
          setRegistered((r) => [`${summary} · ${item.name}`, ...r]);
          setPicked(null);
          setQty('');
          setPrice('');
          add.reset();
        },
      },
    );
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    // Il pannello è in un portal: senza questo il submit risalirebbe a un eventuale form esterno.
    e.stopPropagation();
    save(false);
  };

  const remove = () => {
    if (!movement || !item || !window.confirm(t('stock.confirmDelete'))) return;
    del.mutate({ itemId: item.id, id: movement.id }, { onSuccess: () => done(t('stock.deleted')) });
  };

  const fieldsDisabled = batch && !item;

  return (
    <Sheet title={editing ? t('stock.editMovement') : t('stock.newMovement')} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {editing ? (
          <p className="text-sm text-slate-600">
            <span className="font-medium text-slate-900">{t(`stock.types.${type}`)}</span>
            {onlyReason && (
              <span className="mt-1 block text-xs text-slate-500">
                {t('stock.adjustOnlyReason')}
              </span>
            )}
          </p>
        ) : (
          <div
            role="radiogroup"
            aria-label={t('stock.type')}
            className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1"
          >
            {TYPES.map(({ type: ty, icon: Icon }) => (
              <button
                key={ty}
                type="button"
                role="radio"
                aria-checked={type === ty}
                onClick={() => setType(ty)}
                className={clsx(
                  'flex flex-col items-center gap-0.5 rounded-md py-2 text-xs font-medium',
                  type === ty ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600',
                )}
              >
                <Icon className="size-5" aria-hidden />
                {t(`stock.types.${ty}`)}
              </button>
            ))}
          </div>
        )}

        {batch && (
          <Field label={t('movements.item') + ' *'} group>
            <ItemPicker value={picked} onChange={pick} />
          </Field>
        )}

        <fieldset disabled={fieldsDisabled} className="space-y-4 disabled:opacity-50">
          {!onlyReason && (
            <>
              <Field label={t('item.location')} group>
                <TreeSelect
                  kind="locations"
                  value={locationId}
                  onChange={setLocationId}
                  placeholder={t('item.noLocation')}
                />
              </Field>

              <Field
                label={
                  unit
                    ? t(type === 'adjust' ? 'stock.counted' : 'stock.quantity', { unit })
                    : t(type === 'adjust' ? 'stock.countedNoUnit' : 'stock.quantityNoUnit')
                }
                hint={
                  item
                    ? t('stock.available', { qty: formatQty(available, i18n.language), unit })
                    : undefined
                }
                error={tooMuch ? t('errors.insufficient_stock') : undefined}
              >
                <input
                  className={inputClass}
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  inputMode="decimal"
                  autoFocus={!editing && !batch}
                />
              </Field>
            </>
          )}

          {type === 'in' && (
            <div className="grid grid-cols-[3fr_2fr] gap-3">
              <Field label={t('suppliers.supplier')} group>
                <SupplierPicker
                  value={supplierId}
                  onChange={setSupplierId}
                  emptyLabel={t('suppliers.none')}
                />
              </Field>
              <Field
                label={t('stock.unitPrice', { currency })}
                error={invalidPrice ? t('form.invalidNumber') : undefined}
              >
                <input
                  className={inputClass}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  inputMode="decimal"
                  placeholder={
                    item?.lastPrice ? String(item.lastPrice.unitPrice).replace('.', ',') : '0,00'
                  }
                />
              </Field>
            </div>
          )}
        </fieldset>

        <Field label={t('stock.date')} hint={type === 'in' ? t('stock.dateHintIn') : undefined}>
          <input
            type="date"
            className={inputClass}
            value={date}
            max={today()}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </Field>

        <Field label={t('stock.reason') + ' *'} hint={t('stock.reasonHint')}>
          <input
            className={inputClass}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t(`stock.reasonPlaceholder.${type}`)}
          />
        </Field>

        {error && <p className="text-sm text-red-600">{errorMessage(t, error)}</p>}

        {batch ? (
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="primary"
              onClick={() => save(true)}
              loading={pending}
              disabled={!canSubmit}
            >
              {t('movements.saveAndNext')}
            </Button>
            <Button type="submit" loading={pending} disabled={!canSubmit}>
              {t('movements.saveAndClose')}
            </Button>
          </div>
        ) : (
          <Button
            type="submit"
            variant="primary"
            className="w-full"
            loading={pending}
            disabled={!canSubmit}
          >
            {editing ? t('form.save') : t(`stock.confirm.${type}`)}
          </Button>
        )}
        {editing && (
          <Button variant="danger" className="w-full" onClick={remove} loading={del.isPending}>
            <Trash2 className="size-4" aria-hidden />
            {t('stock.deleteMovement')}
          </Button>
        )}

        {registered.length > 0 && (
          <div className="rounded-lg bg-brand-50 p-3 text-sm">
            <div className="mb-1 font-medium text-brand-700">
              {t('movements.registered', { count: registered.length })}
            </div>
            <ul className="space-y-0.5 text-slate-700">
              {registered.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </div>
        )}
      </form>
    </Sheet>
  );
}

/** Una riga di movimento: identica nella scheda e nell'elenco generale. */
export function MovementRow({
  movement: m,
  unit,
  itemName,
  onSelect,
}: {
  movement: Movement;
  unit: string;
  /** Nell'elenco generale: il componente a cui si riferisce. */
  itemName?: React.ReactNode;
  /** Solo Gestione: la riga si apre per modificarla o eliminarla. */
  onSelect?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const formatPrice = useFormatPrice();
  return (
    <li
      className={clsx(
        'flex items-start gap-3 px-3 py-2',
        onSelect && 'cursor-pointer hover:bg-manage-50',
      )}
      onClick={onSelect}
      onKeyDown={onSelect && ((e) => e.key === 'Enter' && onSelect())}
      tabIndex={onSelect ? 0 : undefined}
      role={onSelect ? 'button' : undefined}
    >
      <span
        className={clsx(
          'w-16 shrink-0 text-right font-semibold tabular-nums',
          m.delta > 0 ? 'text-brand-700' : 'text-red-600',
        )}
      >
        {m.delta > 0 ? '+' : '−'}
        {formatQty(Math.abs(m.delta), i18n.language)}
      </span>
      <div className="min-w-0 flex-1">
        {itemName && (
          <div className="truncate text-xs font-semibold text-slate-700">{itemName}</div>
        )}
        <div className="font-medium">{m.note ?? t(`stock.types.${m.type}`)}</div>
        <div className="text-xs text-slate-500">
          {t(`stock.types.${m.type}`)}
          {m.location && (
            <>
              {' · '}
              <PathText path={m.location.path} />
            </>
          )}
          {m.project && ` · ${m.project.name}`}
          {m.supplier && ` · ${m.supplier.name}`}
          {m.unitPrice !== null && ` · ${formatPrice(m.unitPrice)}/${unit}`}
        </div>
      </div>
      <time dateTime={m.date} className="shrink-0 text-xs text-slate-400">
        {formatDay(m.date, i18n.language)}
      </time>
    </li>
  );
}

const RECENT = 5;

/**
 * Ultimi movimenti del componente. Il resto si vede nell'elenco generale, già filtrato sul componente.
 * Con `onSelect` (solo Gestione) ogni riga si apre per modificarla o eliminarla.
 */
export function MovementHistory({
  item,
  onSelect,
}: {
  item: Item;
  onSelect?: (m: Movement) => void;
}) {
  const { t } = useTranslation();
  const manage = useMode() === 'manage';
  const list = useMovements(item.id, RECENT);
  if (!list.data || list.data.total === 0) return null;

  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold text-slate-500 uppercase">{t('stock.recent')}</h2>
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white text-sm">
        {list.data.movements.map((m) => (
          <MovementRow
            key={m.id}
            movement={m}
            unit={item.unit}
            onSelect={onSelect && (() => onSelect(m))}
          />
        ))}
      </ul>
      {list.data.total > list.data.movements.length && (
        <div className="mt-2 flex justify-center">
          <Link
            to={manage ? '/manage/movements' : '/movements'}
            search={{ item: item.id }}
            className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            {t('stock.showAll', { count: list.data.total })} →
          </Link>
        </div>
      )}
    </section>
  );
}
