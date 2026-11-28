import type { TFunction } from 'i18next';
import { ApiError } from '../api/client';

/** Messaggio leggibile per gli errori API noti. */
export function errorMessage(t: TFunction, err: unknown): string {
  if (err instanceof ApiError) {
    const key = `errors.${err.code}`;
    const msg = t(key);
    return msg === key ? err.message : msg;
  }
  return t('errors.generic');
}
