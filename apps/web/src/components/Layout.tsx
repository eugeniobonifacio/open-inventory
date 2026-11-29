import { Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import { Search, Settings } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { useMode } from './mode';
import { isNavActive, NAV } from './nav';
import { ModeSwitch } from './ModeSwitch';

export function Layout() {
  const { t } = useTranslation();
  const mode = useMode();
  const manage = mode === 'manage';
  const items = NAV[mode];
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();

  /** Porta all'elenco componenti della modalità corrente e mette il cursore nella ricerca. */
  const openSearch = async () => {
    const to = manage ? '/manage' : '/';
    if (pathname !== to) await navigate({ to });
    requestAnimationFrame(() => {
      const input = document.querySelector<HTMLInputElement>('input[type="search"]');
      input?.focus();
      input?.select();
    });
  };

  return (
    <div className="flex min-h-full flex-col" data-mode={mode}>
      <header
        className={clsx(
          'sticky top-0 z-20 pt-[env(safe-area-inset-top)] text-white shadow',
          manage ? 'bg-manage-700' : 'bg-brand-700',
        )}
      >
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-4 px-4">
          <Link to="/" className="flex items-center gap-2 font-semibold">
            <img src="/favicon.svg" alt="" className="size-7" />
            <span>{t('app.name')}</span>
          </Link>
          {manage && (
            <span className="rounded bg-white/20 px-2 py-0.5 text-xs font-semibold tracking-wide uppercase md:hidden">
              {t('mode.manage')}
            </span>
          )}
          <nav className="hidden flex-1 items-center gap-1 md:flex">
            {items
              .filter((i) => !i.switchesMode)
              .map((item) => ({ ...item, active: isNavActive(item, pathname) }))
              .map(({ to, labelKey, icon: Icon, active }) => (
                <Link
                  key={to}
                  to={to}
                  aria-current={active ? 'page' : undefined}
                  className={clsx(
                    'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm hover:bg-white/10',
                    active ? 'bg-white/20 text-white' : 'text-white/85',
                  )}
                >
                  <Icon className="size-4" aria-hidden />
                  {t(labelKey)}
                </Link>
              ))}
          </nav>
          <div className="ml-auto hidden items-center gap-2 md:flex">
            <ModeSwitch />
            <Link
              to="/settings"
              className="rounded-full p-2 hover:bg-white/10"
              aria-label={t('settings.title')}
              title={t('settings.title')}
            >
              <Settings className="size-5" aria-hidden />
            </Link>
          </div>
          {/* Smartphone: ricerca sempre a portata di pollice. */}
          <button
            type="button"
            onClick={() => void openSearch()}
            className="ml-auto rounded-full p-2 hover:bg-white/10 md:hidden"
            aria-label={t('search.open')}
          >
            <Search className="size-6" aria-hidden />
          </button>
          <Link
            to="/settings"
            className="-mr-2 rounded-full p-2 hover:bg-white/10 md:hidden"
            aria-label={t('settings.title')}
          >
            <Settings className="size-6" aria-hidden />
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-4 pb-24 md:pb-8">
        <Outlet />
      </main>

      {/* Bottom nav: solo smartphone, raggiungibile col pollice */}
      <nav
        className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
        aria-label={t('nav.label')}
      >
        <ul
          className="grid"
          style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
        >
          {items.map((item) => {
            const { to, labelKey, icon: Icon, switchesMode } = item;
            const active = !switchesMode && isNavActive(item, pathname);
            return (
              <li key={to}>
                <Link
                  to={to}
                  aria-current={active ? 'page' : undefined}
                  className={clsx(
                    'flex flex-col items-center gap-0.5 py-2 text-xs',
                    switchesMode
                      ? manage
                        ? 'text-brand-700'
                        : 'text-manage-700'
                      : active
                        ? manage
                          ? 'text-manage-700'
                          : 'text-brand-700'
                        : 'text-slate-500',
                  )}
                >
                  <Icon className="size-6" aria-hidden />
                  {t(labelKey)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
