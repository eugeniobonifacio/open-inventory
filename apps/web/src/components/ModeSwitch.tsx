import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Eye, Wrench } from 'lucide-react';
import clsx from 'clsx';
import { useMode } from './mode';

/** Explicit switch between Browse mode and Manage mode (header, desktop). */
export function ModeSwitch() {
  const { t } = useTranslation();
  const mode = useMode();
  return (
    <div
      role="group"
      aria-label={t('mode.browse') + ' / ' + t('mode.manage')}
      className="inline-flex rounded-full bg-white/15 p-0.5 text-sm font-medium"
    >
      {(
        [
          { m: 'browse', to: '/', icon: Eye },
          { m: 'manage', to: '/manage', icon: Wrench },
        ] as const
      ).map(({ m, to, icon: Icon }) => (
        <Link
          key={m}
          to={to}
          aria-current={mode === m ? 'page' : undefined}
          className={clsx(
            'flex items-center gap-1.5 rounded-full px-3 py-1 transition-colors',
            mode === m ? 'bg-white text-slate-900 shadow-sm' : 'text-white/90 hover:bg-white/10',
          )}
        >
          <Icon className="size-4" aria-hidden />
          {t(`mode.${m}`)}
        </Link>
      ))}
    </div>
  );
}
