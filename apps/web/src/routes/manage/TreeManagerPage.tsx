import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { TreeKind, TreeNode } from '@open-inventory/shared';
import { useDeleteNode, useEnsurePath, useSaveNode, useTree } from '../../api/hooks';
import { TreeSelect } from '../../components/TreeSelect';
import { Button, EmptyState, inputClass, PageHeader, Spinner } from '../../components/ui';
import { errorMessage } from '../../lib/errors';
import { parsePath } from '../../lib/text';
import { useToast } from '../../lib/toast';
import { depth } from '../../lib/tree';

/** Gestione di categorie o ubicazioni: aggiunta per percorso, rinomina/sposta, elimina. */
export function TreeManagerPage({ kind }: { kind: TreeKind }) {
  const { t } = useTranslation();
  const toast = useToast();
  const tree = useTree(kind);
  const ensure = useEnsurePath(kind);
  const [newPath, setNewPath] = useState('');
  const [editing, setEditing] = useState<number | null>(null);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    const path = parsePath(newPath);
    if (path.length === 0) return;
    try {
      await ensure.mutateAsync(path);
      setNewPath('');
    } catch (err) {
      toast(errorMessage(t, err), 'error');
    }
  };

  return (
    <section>
      <PageHeader title={t(`nav.${kind}`)}>
        <p className="mt-1 text-sm text-slate-500">{t(`tree.${kind}Intro`)}</p>
      </PageHeader>

      <form onSubmit={(e) => void add(e)} className="mb-4 flex gap-2">
        <input
          className={inputClass}
          value={newPath}
          onChange={(e) => setNewPath(e.target.value)}
          placeholder={t(`tree.${kind}AddPlaceholder`)}
          aria-label={t('tree.add')}
        />
        <Button
          type="submit"
          variant="primary"
          loading={ensure.isPending}
          disabled={!newPath.trim()}
        >
          <Plus className="size-4" aria-hidden />
          <span className="sr-only sm:not-sr-only">{t('tree.add')}</span>
        </Button>
      </form>

      {tree.isPending ? (
        <Spinner />
      ) : tree.isError ? (
        <EmptyState>{t('errors.generic')}</EmptyState>
      ) : tree.data.length === 0 ? (
        <EmptyState>{t('tree.emptyManage')}</EmptyState>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {tree.data.map((n) =>
            editing === n.id ? (
              <EditRow key={n.id} kind={kind} node={n} onDone={() => setEditing(null)} />
            ) : (
              <NodeRow
                key={n.id}
                kind={kind}
                node={n}
                onEdit={() => setEditing(n.id)}
                onAddChild={() => setNewPath([...n.path, ''].join(' / '))}
              />
            ),
          )}
        </ul>
      )}
    </section>
  );
}

function NodeRow({
  kind,
  node,
  onEdit,
  onAddChild,
}: {
  kind: TreeKind;
  node: TreeNode;
  onEdit: () => void;
  onAddChild: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const del = useDeleteNode(kind);

  const remove = async () => {
    const msg = node.itemCount
      ? t('tree.confirmDeleteWithItems', { name: node.name, count: node.itemCount })
      : t('tree.confirmDelete', { name: node.name });
    if (!window.confirm(msg)) return;
    try {
      await del.mutateAsync(node.id);
    } catch (err) {
      toast(errorMessage(t, err), 'error');
    }
  };

  return (
    <li
      className="flex items-center gap-1 py-1.5 pr-1.5"
      style={{ paddingLeft: `${0.75 + depth(node) * 1.25}rem` }}
    >
      <div className="min-w-0 flex-1 py-1">
        <span className={depth(node) === 0 ? 'font-medium' : undefined}>{node.name}</span>
        {node.itemCount > 0 && (
          <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
            {node.itemCount}
          </span>
        )}
        {node.description && (
          <span className="block truncate text-xs text-slate-500">{node.description}</span>
        )}
      </div>
      <Button
        variant="ghost"
        onClick={onAddChild}
        aria-label={t('tree.addChild')}
        title={t('tree.addChild')}
      >
        <Plus className="size-4" aria-hidden />
      </Button>
      <Button
        variant="ghost"
        onClick={onEdit}
        aria-label={t('common.edit')}
        title={t('common.edit')}
      >
        <Pencil className="size-4" aria-hidden />
      </Button>
      <Button
        variant="ghost"
        onClick={() => void remove()}
        loading={del.isPending}
        aria-label={t('common.delete')}
        title={t('common.delete')}
        className="text-red-600"
      >
        {!del.isPending && <Trash2 className="size-4" aria-hidden />}
      </Button>
    </li>
  );
}

function EditRow({ kind, node, onDone }: { kind: TreeKind; node: TreeNode; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const save = useSaveNode(kind);
  const [name, setName] = useState(node.name);
  const [parentId, setParentId] = useState<number | null>(node.parentId);
  const [description, setDescription] = useState(node.description ?? '');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await save.mutateAsync({ id: node.id, data: { name, parentId, description } });
      onDone();
    } catch (err) {
      toast(errorMessage(t, err), 'error');
    }
  };

  return (
    <li className="bg-manage-50 p-3">
      <form onSubmit={(e) => void submit(e)} className="space-y-2">
        <input
          className={inputClass}
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
          aria-label={t('tree.name')}
        />
        <TreeSelect
          kind={kind}
          value={parentId}
          onChange={setParentId}
          placeholder={t('tree.rootLevel')}
        />
        <input
          className={inputClass}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={t('tree.description')}
          aria-label={t('tree.description')}
        />
        <div className="flex gap-2">
          <Button type="submit" variant="primary" loading={save.isPending} disabled={!name.trim()}>
            <Check className="size-4" aria-hidden />
            {t('form.save')}
          </Button>
          <Button onClick={onDone}>
            <X className="size-4" aria-hidden />
            {t('common.cancel')}
          </Button>
        </div>
      </form>
    </li>
  );
}
