import { useState } from 'react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Plus, X } from 'lucide-react';
import clsx from 'clsx';
import type { MovementType, MovementWithItem } from '@open-inventory/shared';
import { useItem } from '../api/hooks';
import { useAllMovements } from '../api/stock';
import { useProject } from '../api/projects';
import { useSuppliers } from '../api/suppliers';
import { useMode } from '../components/mode';
import { MovementDialog, MovementRow } from '../components/StockPanel';
import { TreeSelect } from '../components/TreeSelect';
import { Button, EmptyState, PageHeader, Spinner } from '../components/ui';

export interface MovementFilters {
  item?: number;
  type?: MovementType;
  loc?: number;
  sup?: number;
  proj?: number;
}

const toId = (v: unknown) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

export const validateMovementSearch = (s: Record<string, unknown>): MovementFilters => ({
  item: toId(s.item),
  type: s.type === 'in' || s.type === 'out' || s.type === 'adjust' ? s.type : undefined,
  loc: toId(s.loc),
  sup: toId(s.sup),
  proj: toId(s.proj),
});

const PAGE = 50;
const TYPES: (MovementType | undefined)[] = [undefined, 'in', 'out', 'adjust'];

/**
 * Elenco generale dei movimenti. In Consulta è in sola lettura; in Gestione un movimento si apre
 * per modificarlo o eliminarlo. Il filtro per componente arriva dal link "Vedi tutti" della scheda.
 */
export function MovementsPage() {
  const { t } = useTranslation();
  const manage = useMode() === 'manage';
  const filters = useSearch({ strict: false }) as MovementFilters;
  const navigate = useNavigate();
  const setFilters = (f: MovementFilters) =>
    void navigate({ to: manage ? '/manage/movements' : '/movements', search: f, replace: true });

  const key = JSON.stringify(filters);
  const [page, setPage] = useState({ key, limit: PAGE });
  const limit = page.key === key ? page.limit : PAGE;

  const list = useAllMovements({
    itemId: filters.item,
    type: filters.type,
    locationId: filters.loc,
    supplierId: filters.sup,
    projectId: filters.proj,
    limit,
  });
  const suppliers = useSuppliers();
  const [editing, setEditing] = useState<MovementWithItem | null>(null);
  const [creating, setCreating] = useState(false);

  return (
    <section className="space-y-3">
      <PageHeader
        title={t('nav.movements')}
        actions={
          manage && (
            <Button variant="primary" onClick={() => setCreating(true)}>
              <Plus className="size-4" aria-hidden />
              {t('stock.newMovement')}
            </Button>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        {filters.proj && (
          <ProjectChip
            id={filters.proj}
            onClear={() => setFilters({ ...filters, proj: undefined })}
          />
        )}
        {filters.item && (
          <ItemChip id={filters.item} onClear={() => setFilters({ ...filters, item: undefined })} />
        )}
        <div
          role="radiogroup"
          aria-label={t('stock.type')}
          className="inline-flex rounded-full border border-slate-300 bg-white p-0.5 text-sm"
        >
          {TYPES.map((ty) => (
            <button
              key={ty ?? 'all'}
              type="button"
              role="radio"
              aria-checked={filters.type === ty}
              onClick={() => setFilters({ ...filters, type: ty })}
              className={clsx(
                'rounded-full px-3 py-1',
                filters.type === ty
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-600 hover:bg-slate-100',
              )}
            >
              {ty ? t(`stock.types.${ty}`) : t('movements.all')}
            </button>
          ))}
        </div>
        <TreeSelect
          kind="locations"
          variant="chip"
          value={filters.loc ?? null}
          onChange={(id) => setFilters({ ...filters, loc: id ?? undefined })}
          placeholder={t('nav.locations')}
        />
        <select
          value={filters.sup ?? ''}
          onChange={(e) =>
            setFilters({ ...filters, sup: e.target.value ? Number(e.target.value) : undefined })
          }
          aria-label={t('suppliers.supplier')}
          className={clsx(
            'rounded-full border py-1.5 pr-2 pl-3 text-sm',
            filters.sup
              ? 'border-brand-600 bg-brand-50 text-brand-700'
              : 'border-slate-300 bg-white text-slate-600',
          )}
        >
          <option value="">{t('nav.suppliers')}</option>
          {suppliers.data?.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        {list.data && (
          <span className="ml-auto text-sm text-slate-500">
            {t('movements.count', { count: list.data.total })}
          </span>
        )}
      </div>

      {list.isPending ? (
        <Spinner />
      ) : list.isError ? (
        <EmptyState>{t('errors.generic')}</EmptyState>
      ) : list.data.movements.length === 0 ? (
        <EmptyState>{t('movements.empty')}</EmptyState>
      ) : (
        <>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white text-sm">
            {list.data.movements.map((m) => (
              <MovementRow
                key={m.id}
                movement={m}
                unit={m.item.unit}
                itemName={
                  filters.item ? undefined : (
                    <Link
                      to={manage ? '/manage/items/$id' : '/items/$id'}
                      params={{ id: String(m.item.id) }}
                      onClick={(e) => e.stopPropagation()}
                      className="hover:underline"
                    >
                      {m.item.name}
                    </Link>
                  )
                }
                onSelect={manage ? () => setEditing(m) : undefined}
              />
            ))}
          </ul>
          {list.data.total > list.data.movements.length && (
            <div className="flex justify-center">
              <Button
                onClick={() => setPage({ key, limit: limit + PAGE })}
                loading={list.isFetching}
              >
                {t('search.more')}
              </Button>
            </div>
          )}
        </>
      )}

      {editing && <EditMovement movement={editing} onClose={() => setEditing(null)} />}
      {creating && <MovementDialog onClose={() => setCreating(false)} />}
    </section>
  );
}

function ProjectChip({ id, onClear }: { id: number; onClear: () => void }) {
  const { t } = useTranslation();
  const project = useProject(id);
  return (
    <span className="inline-flex items-center rounded-full border border-brand-600 bg-brand-50 text-sm text-brand-700">
      <span className="max-w-56 truncate py-1.5 pl-3">{project.data?.name ?? '…'}</span>
      <button
        type="button"
        onClick={onClear}
        aria-label={t('common.clear')}
        className="mx-1 rounded-full p-1 hover:bg-black/5"
      >
        <X className="size-4" aria-hidden />
      </button>
    </span>
  );
}

function ItemChip({ id, onClear }: { id: number; onClear: () => void }) {
  const { t } = useTranslation();
  const item = useItem(id);
  return (
    <span className="inline-flex items-center rounded-full border border-brand-600 bg-brand-50 text-sm text-brand-700">
      <span className="max-w-56 truncate py-1.5 pl-3">{item.data?.name ?? '…'}</span>
      <button
        type="button"
        onClick={onClear}
        aria-label={t('common.clear')}
        className="mx-1 rounded-full p-1 hover:bg-black/5"
      >
        <X className="size-4" aria-hidden />
      </button>
    </span>
  );
}

/** Il dialogo di modifica ha bisogno del componente completo (giacenze, unità, ultimo prezzo). */
function EditMovement({ movement, onClose }: { movement: MovementWithItem; onClose: () => void }) {
  const item = useItem(movement.item.id);
  if (!item.data) return null;
  return <MovementDialog item={item.data} movement={movement} onClose={onClose} />;
}
