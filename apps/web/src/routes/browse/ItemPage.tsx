import { getRouteApi, Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { MapPin, Shapes, Wrench } from 'lucide-react';
import { useItem } from '../../api/hooks';
import { Gallery } from '../../components/Gallery';
import { MovementHistory, StockSummary } from '../../components/StockPanel';
import { SupplierList } from '../../components/ItemSuppliers';
import { DocumentList } from '../../components/Documents';
import { TagChip } from '../../components/Tags';
import { EmptyState, PageHeader, PathText, Spinner } from '../../components/ui';

const route = getRouteApi('/items/$id');

/**
 * Read-only part page (Browse mode): no action that modifies data, not even photos or stock.
 * Every change goes explicitly through Manage mode ("Edit" button).
 */
export function ItemPage() {
  const { t } = useTranslation();
  const { id } = route.useParams();
  const item = useItem(Number(id));

  if (item.isPending) return <Spinner />;
  if (item.isError) return <EmptyState>{t('item.notFound')}</EmptyState>;
  const it = item.data;
  const params = Object.entries(it.parameters);

  return (
    <article className="space-y-4">
      <PageHeader
        title={it.name}
        actions={
          <Link
            to="/manage/items/$id"
            params={{ id }}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-manage-500/40 bg-manage-50 px-3.5 py-2 text-sm font-medium text-manage-700 hover:bg-manage-100"
          >
            <Wrench className="size-4" aria-hidden />
            {t('common.edit')}
          </Link>
        }
      >
        {it.sku && (
          <code className="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-sm">
            {it.sku}
          </code>
        )}
        {it.tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {it.tags.map((tg) => (
              <TagChip key={tg.id} tag={tg} link />
            ))}
          </div>
        )}
      </PageHeader>

      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-start">
        <section className="space-y-2">
          <Gallery images={it.images} />
        </section>
        <div className="space-y-4">
          <StockSummary item={it} />
          <section className="grid gap-3 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
            <InfoBox icon={<MapPin className="size-5" aria-hidden />} label={t('item.location')}>
              {it.location ? (
                <Link to="/" search={{ loc: it.location.id }} className="hover:underline">
                  <PathText path={it.location.path} />
                </Link>
              ) : (
                <em className="text-slate-500">{t('item.noLocation')}</em>
              )}
            </InfoBox>
            <InfoBox icon={<Shapes className="size-5" aria-hidden />} label={t('item.category')}>
              {it.category ? (
                <Link to="/" search={{ cat: it.category.id }} className="hover:underline">
                  <PathText path={it.category.path} />
                </Link>
              ) : (
                <em className="text-slate-500">{t('item.noCategory')}</em>
              )}
            </InfoBox>
          </section>

          {params.length > 0 && (
            <section>
              <h2 className="mb-2 text-sm font-semibold text-slate-500 uppercase">
                {t('item.parameters')}
              </h2>
              <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                {params.map(([k, v]) => (
                  <div key={k} className="flex gap-4 px-3 py-2 text-sm">
                    <dt className="w-1/3 shrink-0 text-slate-500">{k}</dt>
                    <dd className="min-w-0 break-words">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {it.description && <TextSection title={t('item.description')} text={it.description} />}
          {it.notes && <TextSection title={t('item.notes')} text={it.notes} />}
        </div>
      </div>
      <DocumentList item={it} />
      <SupplierList item={it} />
      <MovementHistory item={it} />
    </article>
  );
}

function InfoBox({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-3 rounded-xl border border-slate-200 bg-white p-3">
      <div className="text-brand-700">{icon}</div>
      <div className="min-w-0">
        <div className="text-xs text-slate-500">{label}</div>
        <div className="text-base">{children}</div>
      </div>
    </div>
  );
}

function TextSection({ title, text }: { title: string; text: string }) {
  return (
    <section>
      <h2 className="mb-1 text-sm font-semibold text-slate-500 uppercase">{title}</h2>
      <p className="whitespace-pre-wrap">{text}</p>
    </section>
  );
}
