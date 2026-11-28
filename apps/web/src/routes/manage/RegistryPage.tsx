import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import { useTree } from '../../api/hooks';
import { useSuppliers } from '../../api/suppliers';
import { PageHeader } from '../../components/ui';
import { REGISTRY } from '../../components/nav';

/** Anagrafiche (Gestione): categorie, ubicazioni, fornitori. */
export function RegistryPage() {
  const { t } = useTranslation();
  const counts: Record<string, number | undefined> = {
    '/manage/categories': useTree('categories').data?.length,
    '/manage/locations': useTree('locations').data?.length,
    '/manage/suppliers': useSuppliers().data?.length,
  };
  return (
    <section>
      <PageHeader title={t('nav.registry')}>
        <p className="mt-1 text-sm text-slate-500">{t('registry.intro')}</p>
      </PageHeader>
      <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
        {REGISTRY.map(({ to, labelKey, icon: Icon }) => (
          <li key={to}>
            <Link to={to} className="flex items-center gap-3 px-4 py-4 hover:bg-manage-50">
              <Icon className="size-6 text-manage-700" aria-hidden />
              <span className="flex-1 font-medium">{t(labelKey)}</span>
              {counts[to] !== undefined && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                  {counts[to]}
                </span>
              )}
              <ChevronRight className="size-5 text-slate-400" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
