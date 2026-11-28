import { Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface Props {
  value: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
}

/** Unica barra di ricerca dell'app: stessa resa e comportamento in ogni pagina. */
export function SearchBar({ value, onChange, autoFocus }: Props) {
  const { t } = useTranslation();
  return (
    <label className="relative block">
      <span className="sr-only">{t('nav.search')}</span>
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-slate-400"
        aria-hidden
      />
      <input
        type="search"
        inputMode="search"
        enterKeyHint="search"
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={t('search.placeholder')}
        className="w-full rounded-xl border border-slate-200 bg-white py-3 pr-3 pl-10 text-base shadow-sm outline-none placeholder:text-slate-400 focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
      />
    </label>
  );
}
