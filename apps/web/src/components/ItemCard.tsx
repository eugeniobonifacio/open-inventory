import type { ItemSummary } from '@open-inventory/shared';
import { Image as ImageIcon, MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { formatQty } from '../lib/format';
import { TagChip } from './Tags';
import { PathText } from './ui';

/** A part's card in the results: identical in Browse and Manage mode (only the link changes). */
export function ItemCard({ item }: { item: ItemSummary }) {
  const { t } = useTranslation();
  const params = Object.entries(item.parameters).slice(0, 3);
  return (
    <article className="flex h-full gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition-colors hover:border-slate-300">
      <div className="size-16 shrink-0 overflow-hidden rounded-lg bg-slate-100 sm:size-20">
        {item.coverUrl ? (
          <img src={item.coverUrl} alt="" className="size-full object-cover" loading="lazy" />
        ) : (
          <ImageIcon className="m-auto size-full p-5 text-slate-300" aria-hidden />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-medium break-words">{item.name}</h2>
          {item.sku && (
            <code className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
              {item.sku}
            </code>
          )}
        </div>
        {item.category && (
          <span className="text-xs text-slate-500">{item.category.path.at(-1)}</span>
        )}
        {item.tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {item.tags.map((tg) => (
              <TagChip key={tg.id} tag={tg} size="sm" />
            ))}
          </div>
        )}
        {params.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {params.map(([k, v]) => (
              <span key={k} className="rounded bg-slate-50 px-1.5 py-0.5 text-xs text-slate-600">
                <span className="text-slate-400">{k}</span> {v}
              </span>
            ))}
          </div>
        )}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-1 text-xs text-slate-500">
          <span className="flex items-center gap-1">
            <MapPin className="size-3.5 shrink-0" aria-hidden />
            {item.location ? (
              <PathText path={item.location.path} />
            ) : (
              <em>{t('item.noLocation')}</em>
            )}
          </span>
          <StockBadge stock={item.stock} unit={item.unit} low={item.lowStock} />
        </div>
      </div>
    </article>
  );
}

/** Compact stock: red if below minimum stock, grey if zero. */
export function StockBadge({ stock, unit, low }: { stock: number; unit: string; low: boolean }) {
  const { t, i18n } = useTranslation();
  return (
    <span
      className={clsx(
        'rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap',
        low
          ? 'bg-red-100 text-red-700'
          : stock === 0
            ? 'bg-slate-100 text-slate-500'
            : 'bg-brand-50 text-brand-700',
      )}
      title={low ? t('stock.low') : undefined}
    >
      {formatQty(stock, i18n.language)} {unit}
    </span>
  );
}
