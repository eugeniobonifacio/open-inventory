import { getRouteApi, Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { Catalog } from '../../components/Catalog';
import { PageHeader } from '../../components/ui';

const route = getRouteApi('/manage/');

export function ManageItemsPage() {
  const { t } = useTranslation();
  const filters = route.useSearch();
  const navigate = route.useNavigate();
  return (
    <section>
      <PageHeader
        title={t('nav.items')}
        actions={
          <Link
            to="/manage/items/new"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-manage-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-manage-700/90"
          >
            <Plus className="size-4" aria-hidden />
            {t('item.new')}
          </Link>
        }
      />
      <Catalog
        filters={filters}
        onFiltersChange={(f) => void navigate({ search: f, replace: true })}
        empty={t('item.emptyManage')}
        itemLink={(item, card) => (
          <Link to="/manage/items/$id" params={{ id: String(item.id) }} className="block h-full">
            {card}
          </Link>
        )}
      />
    </section>
  );
}
