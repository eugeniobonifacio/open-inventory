import { useState, type FormEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Check, Hash, Pencil, Trash2, X } from 'lucide-react';
import type { Tag } from '@open-inventory/shared';
import { useDeleteTag, useRenameTag, useTags } from '../../api/tags';
import { Button, EmptyState, inputClass, PageHeader, Spinner } from '../../components/ui';
import { errorMessage } from '../../lib/errors';
import { useToast } from '../../lib/toast';

/** Tags (Manage > Lists): counts, rename (or merge), delete. */
export function TagsPage() {
  const { t } = useTranslation();
  const tags = useTags();
  const [editing, setEditing] = useState<number | null>(null);

  return (
    <section>
      <PageHeader title={t('tags.title')}>
        <p className="mt-1 text-sm text-slate-500">{t('tags.intro')}</p>
      </PageHeader>
      {tags.isPending ? (
        <Spinner />
      ) : tags.isError ? (
        <EmptyState>{t('errors.generic')}</EmptyState>
      ) : tags.data.length === 0 ? (
        <EmptyState>{t('tags.empty')}</EmptyState>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {tags.data.map((tg) =>
            editing === tg.id ? (
              <RenameRow key={tg.id} tag={tg} onDone={() => setEditing(null)} />
            ) : (
              <Row key={tg.id} tag={tg} onEdit={() => setEditing(tg.id)} />
            ),
          )}
        </ul>
      )}
    </section>
  );
}

function Row({ tag, onEdit }: { tag: Tag; onEdit: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const del = useDeleteTag();
  const remove = () => {
    if (!window.confirm(t('tags.confirmDelete', { name: tag.name }))) return;
    del.mutate(tag.id, { onError: (err) => toast(errorMessage(t, err), 'error') });
  };
  return (
    <li className="flex items-center gap-1 py-1.5 pr-1.5 pl-3">
      <Link
        to="/manage"
        search={{ tags: [tag.id] }}
        className="flex min-w-0 flex-1 items-center gap-1.5 py-1 hover:underline"
      >
        <Hash className="size-4 shrink-0 text-violet-600" aria-hidden />
        <span className="truncate font-medium">{tag.name}</span>
        <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
          {t('search.count', { count: tag.itemCount })}
        </span>
      </Link>
      <Button variant="ghost" onClick={onEdit} aria-label={t('common.edit')}>
        <Pencil className="size-4" aria-hidden />
      </Button>
      <Button
        variant="ghost"
        className="text-red-600"
        onClick={remove}
        loading={del.isPending}
        aria-label={t('common.delete')}
      >
        {!del.isPending && <Trash2 className="size-4" aria-hidden />}
      </Button>
    </li>
  );
}

function RenameRow({ tag, onDone }: { tag: Tag; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const rename = useRenameTag();
  const [name, setName] = useState(tag.name);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || name.includes(',')) return;
    rename.mutate(
      { id: tag.id, name },
      {
        onSuccess: (kept) => {
          if (kept.id !== tag.id) toast(t('tags.merged'));
          onDone();
        },
        onError: (err) => toast(errorMessage(t, err), 'error'),
      },
    );
  };
  return (
    <li className="bg-manage-50 p-3">
      <form onSubmit={submit} className="flex gap-2">
        <input
          className={inputClass}
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
          aria-label={t('tags.title')}
        />
        <Button
          type="submit"
          variant="primary"
          loading={rename.isPending}
          disabled={!name.trim() || name.includes(',')}
          aria-label={t('form.save')}
        >
          <Check className="size-4" aria-hidden />
        </Button>
        <Button onClick={onDone} aria-label={t('common.cancel')}>
          <X className="size-4" aria-hidden />
        </Button>
      </form>
    </li>
  );
}
