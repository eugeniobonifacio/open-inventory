import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Check, ExternalLink } from 'lucide-react';
import clsx from 'clsx';
import type { Health } from '@open-inventory/shared';
import { api } from '../api/client';
import { PageHeader } from '../components/ui';
import { languageNames, setLanguage } from '../i18n';

const REPO = 'https://github.com/eugeniobonifacio/open-inventory';

/** Per-browser preferences and information about the app. Changes no inventory data. */
export function SettingsPage() {
  const { t, i18n } = useTranslation();
  const [languages, setLanguages] = useState<{ code: string; name: string }[]>([]);
  const health = useQuery({ queryKey: ['health'], queryFn: () => api<Health>('/health') });

  useEffect(() => {
    void languageNames().then(setLanguages);
  }, []);

  return (
    <section className="space-y-8">
      <PageHeader title={t('settings.title')} />

      <div>
        <h2 className="mb-1 text-lg font-semibold">{t('settings.language')}</h2>
        <p className="mb-3 text-sm text-slate-500">{t('settings.languageHint')}</p>
        <div
          role="radiogroup"
          aria-label={t('settings.language')}
          className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white"
        >
          {languages.map(({ code, name }) => {
            const active = i18n.resolvedLanguage === code;
            return (
              <button
                key={code}
                type="button"
                role="radio"
                aria-checked={active}
                lang={code}
                onClick={() => void setLanguage(code)}
                className={clsx(
                  'flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50',
                  active && 'font-medium',
                )}
              >
                <span className="flex-1">{name}</span>
                <span className="text-xs text-slate-400 uppercase">{code}</span>
                <Check
                  className={clsx('size-5 text-brand-700', !active && 'invisible')}
                  aria-hidden
                />
              </button>
            );
          })}
        </div>
        <a
          href={`${REPO}/blob/develop/docs/translations.md`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-flex items-center gap-1 text-sm text-brand-700 hover:underline"
        >
          {t('settings.helpTranslate')}
          <ExternalLink className="size-3.5" aria-hidden />
        </a>
      </div>

      <div>
        <h2 className="mb-3 text-lg font-semibold">{t('settings.about')}</h2>
        <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white text-sm">
          <div className="flex justify-between gap-4 px-4 py-3">
            <dt className="text-slate-500">{t('settings.version')}</dt>
            <dd className="font-mono">{health.data?.version ?? '…'}</dd>
          </div>
          <div className="flex justify-between gap-4 px-4 py-3">
            <dt className="text-slate-500">{t('settings.license')}</dt>
            <dd>
              <a
                href={`${REPO}/blob/develop/LICENSE`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand-700 hover:underline"
              >
                GPL-3.0-or-later
              </a>
            </dd>
          </div>
          <div className="flex justify-between gap-4 px-4 py-3">
            <dt className="text-slate-500">{t('settings.source')}</dt>
            <dd>
              <a
                href={REPO}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-brand-700 hover:underline"
              >
                GitHub
                <ExternalLink className="size-3.5" aria-hidden />
              </a>
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
