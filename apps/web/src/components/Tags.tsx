import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, Hash, X } from 'lucide-react';
import clsx from 'clsx';
import type { TagRef } from '@open-inventory/shared';
import { useTags } from '../api/tags';
import { fold } from '../lib/text';
import { useMode } from './mode';
import { inputClass } from './ui';

/** A tag chip. With `link`, it opens the part list filtered by that tag (in the current mode). */
export function TagChip({
  tag,
  link,
  size = 'md',
}: {
  tag: TagRef;
  link?: boolean;
  size?: 'sm' | 'md';
}) {
  const manage = useMode() === 'manage';
  const cls = clsx(
    'inline-flex items-center gap-0.5 rounded-full bg-violet-50 font-medium text-violet-700',
    size === 'sm' ? 'px-1.5 py-0 text-[11px]' : 'px-2 py-0.5 text-xs',
  );
  const body = (
    <>
      <Hash className={size === 'sm' ? 'size-2.5' : 'size-3'} aria-hidden />
      {tag.name}
    </>
  );
  if (!link) return <span className={cls}>{body}</span>;
  return (
    <Link
      to={manage ? '/manage' : '/'}
      search={{ tags: [tag.id] }}
      className={clsx(cls, 'hover:bg-violet-100')}
    >
      {body}
    </Link>
  );
}

/**
 * Tag editor for the part form: type and press Enter or comma to add, Backspace on an empty field
 * removes the last one. Existing tags are suggested; new ones are created when the part is saved.
 */
export function TagInput({
  value,
  onChange,
}: {
  value: string[];
  onChange: (tags: string[]) => void;
}) {
  const { t } = useTranslation();
  const tags = useTags();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const has = (name: string) => value.some((v) => fold(v) === fold(name));

  const suggestions = useMemo(() => {
    const q = fold(text.trim());
    return (tags.data ?? [])
      .filter((tg) => !has(tg.name) && (!q || fold(tg.name).includes(q)))
      .slice(0, 8);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tags.data, text, value]);

  const add = (raw: string) => {
    const names = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const next = [...value];
    for (const n of names) {
      // Reuse the existing spelling ("smd" → "SMD").
      const existing = tags.data?.find((tg) => fold(tg.name) === fold(n))?.name ?? n;
      if (!next.some((v) => fold(v) === fold(existing))) next.push(existing.slice(0, 40));
    }
    onChange(next);
    setText('');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if ((e.key === 'Enter' || e.key === ',' || e.key === 'Tab') && text.trim()) {
      e.preventDefault();
      add(text);
    } else if (e.key === 'Backspace' && !text && value.length) {
      onChange(value.slice(0, -1));
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div className="relative">
      <div className={clsx(inputClass, 'flex min-h-10 flex-wrap items-center gap-1.5 !py-1.5')}>
        {value.map((name) => (
          <span
            key={name}
            className="inline-flex items-center gap-0.5 rounded-full bg-violet-50 py-0.5 pr-1 pl-2 text-xs font-medium text-violet-700"
          >
            <Hash className="size-3" aria-hidden />
            {name}
            <button
              type="button"
              onClick={() => onChange(value.filter((v) => v !== name))}
              className="rounded-full p-0.5 hover:bg-violet-100"
              aria-label={t('tags.remove', { name })}
            >
              <X className="size-3" aria-hidden />
            </button>
          </span>
        ))}
        <input
          value={text}
          onChange={(e) => {
            const v = e.target.value;
            if (v.endsWith(',')) add(v);
            else setText(v);
          }}
          onKeyDown={onKeyDown}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            // Delay so a click on a suggestion is not lost.
            setTimeout(() => setOpen(false), 150);
            if (text.trim()) add(text);
          }}
          placeholder={value.length ? '' : t('tags.placeholder')}
          aria-label={t('tags.title')}
          className="min-w-24 flex-1 bg-transparent py-0.5 outline-none"
          enterKeyHint="enter"
        />
      </div>
      {open && suggestions.length > 0 && (
        <ul
          role="listbox"
          className="absolute inset-x-0 z-30 mt-1 max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
        >
          {suggestions.map((tg) => (
            <li
              key={tg.id}
              role="option"
              aria-selected={false}
              onMouseDown={(e) => {
                e.preventDefault();
                add(tg.name);
              }}
              className="flex cursor-pointer items-center justify-between px-3 py-2 text-sm hover:bg-slate-100"
            >
              <span className="flex items-center gap-1">
                <Hash className="size-3.5 text-violet-600" aria-hidden />
                {tg.name}
              </span>
              <span className="text-xs text-slate-400">{tg.itemCount}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Search filter: pick one or more tags (parts must have all of them). */
export function TagFilter({
  value,
  onChange,
}: {
  value: number[];
  onChange: (ids: number[]) => void;
}) {
  const { t } = useTranslation();
  const tags = useTags();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = (tags.data ?? []).filter((tg) => value.includes(tg.id));
  const visible = (tags.data ?? []).filter(
    (tg) => !text.trim() || fold(tg.name).includes(fold(text.trim())),
  );

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  if (!tags.data?.length && !value.length) return null;

  const toggle = (id: number) =>
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);

  return (
    <div ref={rootRef} className="relative inline-block">
      <div
        className={clsx(
          'flex items-center rounded-full border text-sm',
          value.length
            ? 'border-violet-400 bg-violet-50 text-violet-700'
            : 'border-slate-300 bg-white text-slate-600',
        )}
      >
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="flex max-w-56 items-center gap-1 py-1.5 pr-1 pl-3"
        >
          <Hash className="size-4 shrink-0" aria-hidden />
          <span className="truncate">
            {selected.length ? selected.map((tg) => tg.name).join(', ') : t('tags.title')}
          </span>
          {!value.length && <ChevronDown className="size-4 shrink-0 opacity-60" aria-hidden />}
        </button>
        {value.length > 0 && (
          <button
            type="button"
            onClick={() => onChange([])}
            aria-label={t('common.clear')}
            className="mr-1 rounded-full p-1 hover:bg-black/5"
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>
      {open && (
        <div className="absolute left-0 z-30 mt-1 w-64 max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
          <input
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t('tree.search')}
            className="w-full border-b border-slate-200 px-3 py-2.5 text-base outline-none md:text-sm"
            aria-label={t('tags.title')}
          />
          <ul role="listbox" aria-multiselectable className="max-h-64 overflow-y-auto py-1">
            {visible.map((tg) => {
              const on = value.includes(tg.id);
              return (
                <li
                  key={tg.id}
                  role="option"
                  aria-selected={on}
                  onClick={() => toggle(tg.id)}
                  className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm hover:bg-slate-100"
                >
                  <Check
                    className={clsx('size-4 text-violet-700', !on && 'invisible')}
                    aria-hidden
                  />
                  <span className="flex-1">{tg.name}</span>
                  <span className="text-xs text-slate-400">{tg.itemCount}</span>
                </li>
              );
            })}
            {visible.length === 0 && (
              <li className="px-3 py-2 text-sm text-slate-500">{t('tree.noMatches')}</li>
            )}
          </ul>
          {value.length > 1 && (
            <p className="border-t border-slate-100 px-3 py-1.5 text-xs text-slate-500">
              {t('tags.allHint')}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
