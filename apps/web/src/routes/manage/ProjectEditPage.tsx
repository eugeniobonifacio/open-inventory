import { useState, type FormEvent } from 'react';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeftRight,
  Check,
  Eye,
  PackageMinus,
  Pencil,
  Plus,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react';
import clsx from 'clsx';
import {
  PROJECT_STATUSES,
  today,
  type BomLine,
  type ItemSummary,
  type Project,
  type ProjectStatus,
} from '@open-inventory/shared';
import {
  useAddLine,
  useConsume,
  useDeleteProject,
  usePlan,
  useProject,
  useRemoveLine,
  useSaveProject,
  useUpdateLine,
} from '../../api/projects';
import { ItemPicker } from '../../components/ItemPicker';
import { BomRow, ProjectStats } from '../../components/Projects';
import { Sheet } from '../../components/Sheet';
import {
  Button,
  EmptyState,
  Field,
  inputClass,
  PageHeader,
  PathText,
  Spinner,
} from '../../components/ui';
import { errorMessage } from '../../lib/errors';
import { formatQty, parseQty } from '../../lib/format';
import { useToast } from '../../lib/toast';

const route = getRouteApi('/manage/projects/$id');

export function ProjectEditPage() {
  const { t } = useTranslation();
  const { id } = route.useParams();
  const project = useProject(Number(id));
  const [consuming, setConsuming] = useState(false);
  if (project.isPending) return <Spinner />;
  if (project.isError) return <EmptyState>{t('projects.notFound')}</EmptyState>;
  const p = project.data;

  return (
    <article className="space-y-6">
      <PageHeader
        title={p.name}
        actions={
          <Link
            to="/projects/$id"
            params={{ id }}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-brand-700 hover:bg-brand-50"
          >
            <Eye className="size-4" aria-hidden />
            {t('item.view')}
          </Link>
        }
      />
      <ProjectForm key={p.updatedAt} project={p} />

      <section className="space-y-3 border-t border-slate-200 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{t('projects.bom')}</h2>
          <Button
            variant="primary"
            onClick={() => setConsuming(true)}
            disabled={p.lines.length === 0}
          >
            <PackageMinus className="size-4" aria-hidden />
            {t('projects.consume')}
          </Button>
        </div>
        <ProjectStats project={p} />
        <BomEditor project={p} />
        <Link
          to="/manage/movements"
          search={{ proj: p.id }}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:underline"
        >
          <ArrowLeftRight className="size-4" aria-hidden />
          {t('projects.movements')} →
        </Link>
      </section>
      {consuming && <ConsumeDialog project={p} onClose={() => setConsuming(false)} />}
    </article>
  );
}

function ProjectForm({ project }: { project: Project }) {
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const save = useSaveProject();
  const del = useDeleteProject();
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description ?? '');
  const [status, setStatus] = useState<ProjectStatus>(project.status);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      { id: project.id, data: { name, description, status } },
      {
        onSuccess: () => toast(t('form.saved')),
        onError: (err) => toast(errorMessage(t, err), 'error'),
      },
    );
  };
  const remove = () => {
    if (!window.confirm(t('projects.confirmDelete', { name: project.name }))) return;
    del.mutate(project.id, { onSuccess: () => void navigate({ to: '/manage/projects' }) });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <Field label={t('item.name') + ' *'}>
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={t('projects.statusLabel')}>
          <select
            className={inputClass}
            value={status}
            onChange={(e) => setStatus(e.target.value as ProjectStatus)}
          >
            {PROJECT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`projects.status.${s}`)}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label={t('item.description')}>
        <textarea
          className={inputClass}
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" variant="primary" loading={save.isPending} disabled={!name.trim()}>
          {t('form.save')}
        </Button>
        <Button variant="danger" className="ml-auto" onClick={remove} loading={del.isPending}>
          <Trash2 className="size-4" aria-hidden />
          {t('common.delete')}
        </Button>
      </div>
    </form>
  );
}

function BomEditor({ project }: { project: Project }) {
  const { t } = useTranslation();
  const toast = useToast();
  const remove = useRemoveLine(project.id);
  const [editing, setEditing] = useState<number | null>(null);

  return (
    <div className="space-y-3">
      {project.lines.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {project.lines.map((l) =>
            editing === l.id ? (
              <li key={l.id} className="bg-manage-50 p-3">
                <LineForm project={project} line={l} onDone={() => setEditing(null)} />
              </li>
            ) : (
              <BomRow
                key={l.id}
                line={l}
                actions={
                  <div className="flex shrink-0">
                    <Button
                      variant="ghost"
                      onClick={() => setEditing(l.id)}
                      aria-label={t('common.edit')}
                    >
                      <Pencil className="size-4" aria-hidden />
                    </Button>
                    <Button
                      variant="ghost"
                      className="text-red-600"
                      aria-label={t('common.remove')}
                      onClick={() =>
                        remove.mutate(l.id, {
                          onError: (err) => toast(errorMessage(t, err), 'error'),
                        })
                      }
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </div>
                }
              />
            ),
          )}
        </ul>
      )}
      <div className="rounded-xl border border-slate-200 bg-manage-50 p-3">
        <LineForm project={project} />
      </div>
    </div>
  );
}

/** Aggiunta (senza `line`) o modifica di una riga della distinta. */
function LineForm({
  project,
  line,
  onDone,
}: {
  project: Project;
  line?: BomLine;
  onDone?: () => void;
}) {
  const { t } = useTranslation();
  const add = useAddLine(project.id);
  const update = useUpdateLine(project.id);
  const [item, setItem] = useState<ItemSummary | null>(null);
  const [qty, setQty] = useState(line ? String(line.quantity).replace('.', ',') : '1');
  const [note, setNote] = useState(line?.note ?? '');
  const quantity = parseQty(qty);
  const valid = Number.isFinite(quantity) && quantity > 0 && (line !== undefined || item !== null);
  const error = add.error ?? update.error;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    if (line) {
      update.mutate({ id: line.id, data: { quantity, note } }, { onSuccess: onDone });
    } else {
      add.mutate(
        { itemId: item!.id, quantity, note },
        {
          onSuccess: () => {
            setItem(null);
            setQty('1');
            setNote('');
          },
        },
      );
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      {!line && (
        <Field label={t('projects.addPart')} group>
          <ItemPicker value={item} onChange={setItem} />
        </Field>
      )}
      <div className="grid grid-cols-[1fr_2fr] gap-3">
        <Field label={t('projects.perBuild')}>
          <input
            className={inputClass}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            inputMode="decimal"
          />
        </Field>
        <Field label={t('projects.lineNote')}>
          <input
            className={inputClass}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="R1, R2, R5"
          />
        </Field>
      </div>
      {error && <p className="text-sm text-red-600">{errorMessage(t, error)}</p>}
      <div className="flex gap-2">
        <Button
          type="submit"
          variant="primary"
          loading={add.isPending || update.isPending}
          disabled={!valid}
        >
          {line ? (
            <Check className="size-4" aria-hidden />
          ) : (
            <Plus className="size-4" aria-hidden />
          )}
          {line ? t('form.save') : t('projects.addLine')}
        </Button>
        {onDone && (
          <Button onClick={onDone}>
            <X className="size-4" aria-hidden />
            {t('common.cancel')}
          </Button>
        )}
      </div>
    </form>
  );
}

/** Preleva i componenti per N esemplari: anteprima da dove si preleva, poi tutto o niente. */
function ConsumeDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const consume = useConsume(project.id);
  const [buildsText, setBuildsText] = useState('1');
  const [date, setDate] = useState(today());
  const [reason, setReason] = useState(t('projects.consumeReason', { name: project.name }));
  const builds = Number(buildsText);
  const validBuilds = Number.isInteger(builds) && builds > 0;
  const plan = usePlan(project.id, validBuilds ? builds : 0, validBuilds);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!plan.data?.feasible || !reason.trim()) return;
    consume.mutate(
      { builds, date, note: reason },
      {
        onSuccess: (r) => {
          toast(t('projects.consumed', { count: r.movements }));
          onClose();
        },
      },
    );
  };

  return (
    <Sheet title={t('projects.consume')} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('projects.builds')}>
            <input
              className={inputClass}
              value={buildsText}
              onChange={(e) => setBuildsText(e.target.value)}
              inputMode="numeric"
              autoFocus
            />
          </Field>
          <Field label={t('stock.date')}>
            <input
              type="date"
              className={inputClass}
              value={date}
              max={today()}
              onChange={(e) => setDate(e.target.value)}
            />
          </Field>
        </div>
        <Field label={t('stock.reason') + ' *'}>
          <input
            className={inputClass}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>

        {plan.data && (
          <div>
            <h3 className="mb-1 text-sm font-medium text-slate-700">{t('projects.preview')}</h3>
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
              {plan.data.lines.map((l) => (
                <li key={l.lineId} className={clsx('px-3 py-2', l.missing > 0 && 'bg-red-50')}>
                  <div className="flex justify-between gap-2">
                    <span className="font-medium">{l.item.name}</span>
                    <span className="font-semibold tabular-nums">
                      −{formatQty(l.needed, i18n.language)} {l.item.unit}
                    </span>
                  </div>
                  {l.takes.map((tk, i) => (
                    <div key={i} className="flex justify-between gap-2 text-xs text-slate-500">
                      {tk.location ? (
                        <PathText path={tk.location.path} />
                      ) : (
                        <em>{t('item.noLocation')}</em>
                      )}
                      <span className="tabular-nums">{formatQty(tk.quantity, i18n.language)}</span>
                    </div>
                  ))}
                  {l.missing > 0 && (
                    <div className="flex items-center gap-1 text-xs font-medium text-red-600">
                      <TriangleAlert className="size-3.5" aria-hidden />
                      {t('projects.missing', {
                        qty: formatQty(l.missing, i18n.language),
                        unit: l.item.unit,
                      })}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {consume.isError && (
          <p className="text-sm text-red-600">{errorMessage(t, consume.error)}</p>
        )}
        <Button
          type="submit"
          variant="primary"
          className="w-full"
          loading={consume.isPending}
          disabled={!validBuilds || !plan.data?.feasible || !reason.trim() || plan.isFetching}
        >
          {plan.data && !plan.data.feasible
            ? t('projects.notEnough')
            : t('projects.confirmConsume', { count: builds || 0 })}
        </Button>
      </form>
    </Sheet>
  );
}
