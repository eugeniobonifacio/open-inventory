import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, X } from 'lucide-react';
import clsx from 'clsx';
import type { ItemSummary } from '@open-inventory/shared';
import { useSearch } from '../api/hooks';
import { useDebounced } from '../lib/useDebounced';
import { formatQty } from '../lib/format';
import { inputClass } from './ui';

/** Scelta di un componente con la stessa ricerca del catalogo (nome, codici, parametri…). */
export function ItemPicker({
  value,
  onChange,
}: {
  value: ItemSummary | null;
  onChange: (item: ItemSummary | null) => void;
}) {
  const { t, i18n } = useTranslation();
  const [text, setText] = useState('');
  const q = useDebounced(text.trim(), 200);
  const results = useSearch({ q: q || undefined }, 8);
  const [active, setActive] = useState(0);
  // Solo risultati della ricerca appena digitata: mai quelli della precedente (si sceglierebbe
  // il componente sbagliato durante il debounce o mentre arriva la risposta).
  const fresh = q !== '' && q === text.trim() && !results.isPlaceholderData;
  const items = fresh ? (results.data?.items ?? []) : [];

  if (value) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2">
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{value.name}</div>
          {value.sku && <div className="text-xs text-slate-500">{value.sku}</div>}
        </div>
        <button
          type="button"
          onClick={() => onChange(null)}
          className="rounded-full p-1 hover:bg-slate-100"
          aria-label={t('movements.changeItem')}
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
    );
  }

  const choose = (it: ItemSummary) => {
    onChange(it);
    setText('');
  };

  return (
    <div className="relative">
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
        aria-hidden
      />
      <input
        className={clsx(inputClass, 'pl-9')}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, items.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            if (items[active]) choose(items[active]);
          }
        }}
        placeholder={t('movements.searchItem')}
        aria-label={t('movements.item')}
        role="combobox"
        aria-expanded={items.length > 0}
        autoFocus
      />
      {q && (
        <ul
          role="listbox"
          className="mt-1 max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
        >
          {fresh && items.length === 0 && !results.isFetching && (
            <li className="px-3 py-2 text-sm text-slate-500">{t('search.noResults')}</li>
          )}
          {items.map((it, i) => (
            <li
              key={it.id}
              role="option"
              aria-selected={i === active}
              onPointerEnter={() => setActive(i)}
              onClick={() => choose(it)}
              className={clsx(
                'flex cursor-pointer items-center gap-2 px-3 py-2 text-sm',
                i === active && 'bg-slate-100',
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{it.name}</span>
                {it.sku && <span className="text-xs text-slate-500">{it.sku}</span>}
              </span>
              <span className="shrink-0 text-xs text-slate-500 tabular-nums">
                {formatQty(it.stock, i18n.language)} {it.unit}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
