import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { ChevronRight, FileSpreadsheet, HardDriveDownload } from 'lucide-react';
import { useTree } from '../../api/hooks';
import { useSuppliers } from '../../api/suppliers';
import { useTags } from '../../api/tags';
import { PageHeader } from '../../components/ui';
import { REGISTRY } from '../../components/nav';

/** Lists (Manage mode): categories, locations, suppliers. */
export function RegistryPage() {
  const { t } = useTranslation();
  const counts: Record<string, number | undefined> = {
    '/manage/categories': useTree('categories').data?.length,
    '/manage/locations': useTree('locations').data?.length,
    '/manage/suppliers': useSuppliers().data?.length,
    '/manage/tags': useTags().data?.length,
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

      <h2 className="mt-8 mb-1 text-lg font-semibold">{t('data.title')}</h2>
      <p className="mb-3 text-sm text-slate-500">{t('data.intro')}</p>
      <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
        {(
          [
            ['/api/backup', HardDriveDownload, 'data.backup', 'data.backupHint'],
            ['/api/export/items.csv', FileSpreadsheet, 'data.exportItems', 'data.exportItemsHint'],
          ] as const
        ).map(([href, Icon, label, hint]) => (
          <li key={href}>
            {/* Direct download: the server responds with Content-Disposition: attachment. */}
            <a
              href={href}
              download
              className="flex items-center gap-3 px-4 py-4 hover:bg-manage-50"
            >
              <Icon className="size-6 shrink-0 text-manage-700" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{t(label)}</span>
                <span className="block text-xs text-slate-500">{t(hint)}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
