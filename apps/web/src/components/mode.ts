import { useRouterState } from '@tanstack/react-router';

export type Mode = 'browse' | 'manage';

export const MANAGE_PREFIX = '/manage';

export function modeFromPath(pathname: string): Mode {
  return pathname === MANAGE_PREFIX || pathname.startsWith(`${MANAGE_PREFIX}/`)
    ? 'manage'
    : 'browse';
}

/** The mode is derived from the URL: no hidden state, links are shareable. */
export function useMode(): Mode {
  return useRouterState({ select: (s) => modeFromPath(s.location.pathname) });
}
