import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { TriangleAlert } from 'lucide-react';
import type { ItemSummary } from '@open-inventory/shared';
import { useSearch, type CatalogFilters } from '../api/hooks';
import { useDebounced } from '../lib/useDebounced';
import { SearchBar } from './SearchBar';
import { TreeSelect } from './TreeSelect';
import { ItemCard } from './ItemCard';
import { TagFilter } from './Tags';
import { Button, EmptyState, Spinner } from './ui';

const PAGE = 50;

interface Props {
  filters: CatalogFilters;
  onFiltersChange: (f: CatalogFilters) => void;
  itemLink: (item: ItemSummary, children: ReactNode) => ReactNode;
  empty?: ReactNode;
}

/** Search + filters + results: the same block in Browse mode and Manage mode. */
export function Catalog({ filters, onFiltersChange, itemLink, empty }: Props) {
  const { t } = useTranslation();
  const urlQ = filters.q ?? '';
  const [text, setText] = useState(urlQ);
  const [syncedQ, setSyncedQ] = useState(urlQ);
  // A URL changed from outside (back, "location" link) realigns the text.
  if (urlQ !== syncedQ) {
    setSyncedQ(urlQ);
    if (text.trim() !== urlQ) setText(urlQ);
  }

  // Typed text updates the URL with a debounce.
  const q = useDebounced(text.trim());
  useEffect(() => {
    if (q !== urlQ) onFiltersChange({ ...filters, q: q || undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  // "Show more" restarts from one page when the filters change.
  const filtersKey = JSON.stringify(filters);
  const [page, setPage] = useState({ key: filtersKey, limit: PAGE });
  const limit = page.key === filtersKey ? page.limit : PAGE;
  const setLimit = (fn: (l: number) => number) => setPage({ key: filtersKey, limit: fn(limit) });

  const search = useSearch(filters, limit);
  const hasFilters = Boolean(
    filters.q || filters.cat || filters.loc || filters.low || filters.tags?.length,
  );

  return (
    <div className="space-y-3">
      <SearchBar value={text} onChange={setText} />
      <div className="flex flex-wrap items-center gap-2">
        <TreeSelect
          kind="categories"
          variant="chip"
          value={filters.cat ?? null}
          onChange={(id) => onFiltersChange({ ...filters, cat: id ?? undefined })}
          placeholder={t('nav.categories')}
        />
        <TreeSelect
          kind="locations"
          variant="chip"
          value={filters.loc ?? null}
          onChange={(id) => onFiltersChange({ ...filters, loc: id ?? undefined })}
          placeholder={t('nav.locations')}
        />
        <TagFilter
          value={filters.tags ?? []}
          onChange={(ids) => onFiltersChange({ ...filters, tags: ids.length ? ids : undefined })}
        />
        <button
          type="button"
          aria-pressed={Boolean(filters.low)}
          onClick={() => onFiltersChange({ ...filters, low: filters.low ? undefined : true })}
          className={clsx(
            'inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm',
            filters.low
              ? 'border-red-300 bg-red-50 text-red-700'
              : 'border-slate-300 bg-white text-slate-600',
          )}
        >
          <TriangleAlert className="size-4" aria-hidden />
          {t('stock.lowFilter')}
        </button>
        {search.data && (
          <span className="ml-auto text-sm text-slate-500">
            {t('search.count', { count: search.data.total })}
          </span>
        )}
      </div>

      {search.isPending ? (
        <Spinner />
      ) : search.isError ? (
        <EmptyState>{t('errors.generic')}</EmptyState>
      ) : search.data.items.length === 0 ? (
        <EmptyState>
          {hasFilters ? t('search.noResults') : (empty ?? t('search.emptyCatalog'))}
        </EmptyState>
      ) : (
        <>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {search.data.items.map((item) => (
              <li key={item.id}>{itemLink(item, <ItemCard item={item} />)}</li>
            ))}
          </ul>
          {search.data.total > search.data.items.length && (
            <div className="flex justify-center">
              <Button onClick={() => setLimit((l) => l + PAGE)} loading={search.isFetching}>
                {t('search.more')}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
