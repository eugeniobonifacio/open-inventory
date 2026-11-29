import { useTranslation } from 'react-i18next';
import { useConfig } from '../api/suppliers';
import { formatPrice } from './format';

/** Formats a price in the currency configured on the server. */
export function useFormatPrice() {
  const { i18n } = useTranslation();
  const config = useConfig();
  return (n: number) => formatPrice(n, config.data?.currency ?? 'EUR', i18n.language);
}

export function useCurrency() {
  return useConfig().data?.currency ?? 'EUR';
}
