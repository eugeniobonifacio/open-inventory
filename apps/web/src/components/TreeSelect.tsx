import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, Plus, X } from 'lucide-react';
import clsx from 'clsx';
import type { TreeKind, TreeNode } from '@open-inventory/shared';
import { useEnsurePath, useTree } from '../api/hooks';
import { fold, formatPath, matchesAll, parsePath } from '../lib/text';
import { errorMessage } from '../lib/errors';

interface Props {
  kind: TreeKind;
  value: number | null;
  onChange: (id: number | null) => void;
  /** In Gestione: permette di creare il percorso digitato ("Armadio / Cassetto 3"). */
  allowCreate?: boolean;
  /** Resa come chip di filtro (ricerca) invece che come campo di form. */
  variant?: 'field' | 'chip';
  placeholder: string;
}

type Option =
  { type: 'node'; node: TreeNode } | { type: 'create'; path: string[] } | { type: 'none' };

/** Combobox per categorie/ubicazioni: cerca nei percorsi, crea al volo. */
export function TreeSelect({
  kind,
  value,
  onChange,
  allowCreate,
  variant = 'field',
  placeholder,
}: Props) {
  const { t } = useTranslation();
  const tree = useTree(kind);
  const ensure = useEnsurePath(kind);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const nodes = useMemo(() => tree.data ?? [], [tree.data]);
  const selected = nodes.find((n) => n.id === value) ?? null;

  const options = useMemo<Option[]>(() => {
    const q = text.trim();
    const matches = nodes.filter((n) => !q || matchesAll(n.path.join(' / '), q));
    const opts: Option[] = matches.map((node) => ({ type: 'node', node }));
    const path = parsePath(q);
    const exists = nodes.some((n) => fold(n.path.join('/')) === fold(path.join('/')));
    if (allowCreate && path.length > 0 && !exists) opts.push({ type: 'create', path });
    if (!q && value !== null) opts.unshift({ type: 'none' });
    return opts;
  }, [nodes, text, allowCreate, value]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  const choose = async (opt: Option) => {
    if (opt.type === 'none') onChange(null);
    else if (opt.type === 'node') onChange(opt.node.id);
    else {
      const node = await ensure.mutateAsync(opt.path);
      onChange(node.id);
    }
    setText('');
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, options.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const opt = options[active];
      if (opt) void choose(opt);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  const chip = variant === 'chip';

  return (
    <div ref={rootRef} className={clsx('relative', chip ? 'inline-block' : 'block')}>
      <div
        className={clsx(
          'flex items-center',
          chip
            ? clsx(
                'rounded-full border text-sm',
                selected
                  ? 'border-brand-600 bg-brand-50 text-brand-700'
                  : 'border-slate-300 bg-white text-slate-600',
              )
            : 'rounded-lg border border-slate-300 bg-white',
        )}
      >
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => {
            setOpen((o) => !o);
            setActive(0);
          }}
          className={clsx(
            'flex min-w-0 flex-1 items-center gap-1 text-left',
            chip ? 'py-1.5 pr-1 pl-3' : 'min-h-10 px-3 py-2 text-base md:text-sm',
          )}
        >
          <span className={clsx('truncate', !selected && !chip && 'text-slate-400')}>
            {selected ? (chip ? selected.name : formatPath(selected.path)) : placeholder}
          </span>
          {!selected && <ChevronDown className="size-4 shrink-0 opacity-60" aria-hidden />}
        </button>
        {selected && (
          <button
            type="button"
            onClick={() => onChange(null)}
            aria-label={t('common.clear')}
            className={clsx('shrink-0 rounded-full p-1 hover:bg-black/5', chip ? 'mr-1' : 'mr-2')}
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>

      {open && (
        <div
          className={clsx(
            'absolute z-30 mt-1 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg',
            chip ? 'left-0 w-72 max-w-[calc(100vw-2rem)]' : 'inset-x-0',
          )}
        >
          <input
            autoFocus
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            role="combobox"
            aria-controls={listId}
            aria-expanded
            placeholder={allowCreate ? t('tree.searchOrCreate') : t('tree.search')}
            className="w-full border-b border-slate-200 px-3 py-2.5 text-base outline-none md:text-sm"
          />
          <ul id={listId} role="listbox" className="max-h-72 overflow-y-auto py-1">
            {options.length === 0 && (
              <li className="px-3 py-2 text-sm text-slate-500">
                {nodes.length === 0 && allowCreate
                  ? t('tree.emptyCreateHint')
                  : t('tree.noMatches')}
              </li>
            )}
            {options.map((opt, i) => (
              <li
                key={opt.type === 'node' ? opt.node.id : opt.type}
                role="option"
                aria-selected={i === active}
                onPointerEnter={() => setActive(i)}
                onClick={() => void choose(opt)}
                className={clsx(
                  'flex cursor-pointer items-center gap-2 px-3 py-2 text-sm',
                  i === active && 'bg-slate-100',
                )}
              >
                {opt.type === 'node' && (
                  <>
                    <span className="min-w-0 flex-1 truncate">
                      {opt.node.path.length > 1 && (
                        <span className="text-slate-400">
                          {formatPath(opt.node.path.slice(0, -1))} ›{' '}
                        </span>
                      )}
                      {opt.node.name}
                    </span>
                    {opt.node.id === value && (
                      <Check className="size-4 text-slate-500" aria-hidden />
                    )}
                  </>
                )}
                {opt.type === 'none' && (
                  <span className="text-slate-500 italic">{t('tree.none')}</span>
                )}
                {opt.type === 'create' && (
                  <span className="flex items-center gap-1.5 font-medium text-manage-700">
                    <Plus className="size-4" aria-hidden />
                    {t('tree.create', { path: formatPath(opt.path) })}
                  </span>
                )}
              </li>
            ))}
          </ul>
          {allowCreate && (
            <p className="border-t border-slate-100 px-3 py-1.5 text-xs text-slate-500">
              {ensure.isError ? (
                <span className="text-red-600">{errorMessage(t, ensure.error)}</span>
              ) : (
                t('tree.pathHint')
              )}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
