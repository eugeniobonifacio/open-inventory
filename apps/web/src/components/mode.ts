import { useRouterState } from '@tanstack/react-router';

export type Mode = 'browse' | 'manage';

export const MANAGE_PREFIX = '/manage';

export function modeFromPath(pathname: string): Mode {
  return pathname === MANAGE_PREFIX || pathname.startsWith(`${MANAGE_PREFIX}/`)
    ? 'manage'
    : 'browse';
}

/** La modalità è derivata dall'URL: niente stato nascosto, i link sono condivisibili. */
export function useMode(): Mode {
  return useRouterState({ select: (s) => modeFromPath(s.location.pathname) });
}
