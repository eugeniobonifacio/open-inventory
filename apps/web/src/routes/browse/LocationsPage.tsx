import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import { useTree } from '../../api/hooks';
import { EmptyState, PageHeader, Spinner } from '../../components/ui';
import { depth, subtreeCounts } from '../../lib/tree';

/** Ubicazioni in sola lettura: un tocco apre la ricerca filtrata su quel punto. */
export function LocationsPage() {
  const { t } = useTranslation();
  const tree = useTree('locations');

  if (tree.isPending) return <Spinner />;
  if (tree.isError) return <EmptyState>{t('errors.generic')}</EmptyState>;
  const counts = subtreeCounts(tree.data);

  return (
    <section>
      <PageHeader title={t('nav.locations')} />
      {tree.data.length === 0 ? (
        <EmptyState>{t('tree.emptyBrowse')}</EmptyState>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {tree.data.map((n) => (
            <li key={n.id}>
              <Link
                to="/"
                search={{ loc: n.id }}
                className="flex items-center gap-2 py-3 pr-3 hover:bg-slate-50"
                style={{ paddingLeft: `${0.75 + depth(n) * 1.25}rem` }}
              >
                <span className="min-w-0 flex-1">
                  <span className={depth(n) === 0 ? 'font-medium' : undefined}>{n.name}</span>
                  {n.description && (
                    <span className="block truncate text-xs text-slate-500">{n.description}</span>
                  )}
                </span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                  {counts.get(n.id) ?? 0}
                </span>
                <ChevronRight className="size-4 text-slate-400" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
