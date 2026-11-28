import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Check, Image as ImageIcon, TriangleAlert } from 'lucide-react';
import clsx from 'clsx';
import type { BomLine, Project, ProjectStatus, ProjectSummary } from '@open-inventory/shared';
import { formatQty } from '../lib/format';
import { useFormatPrice } from '../lib/usePrice';
import { useMode } from './mode';

const STATUS_STYLE: Record<ProjectStatus, string> = {
  planned: 'bg-slate-100 text-slate-600',
  active: 'bg-brand-50 text-brand-700',
  done: 'bg-slate-800 text-white',
};

export function StatusBadge({ status }: { status: ProjectStatus }) {
  const { t } = useTranslation();
  return (
    <span className={clsx('rounded-full px-2 py-0.5 text-xs font-medium', STATUS_STYLE[status])}>
      {t(`projects.status.${status}`)}
    </span>
  );
}

/** Esemplari costruibili: verde se almeno uno, rosso se zero. */
export function Buildable({ n }: { n: number | null }) {
  const { t } = useTranslation();
  if (n === null) return <span className="text-xs text-slate-400">{t('projects.emptyBom')}</span>;
  return (
    <span className={clsx('text-xs font-semibold', n > 0 ? 'text-brand-700' : 'text-red-600')}>
      {t('projects.buildable', { count: n })}
    </span>
  );
}

export function ProjectCard({ project }: { project: ProjectSummary }) {
  const { t } = useTranslation();
  return (
    <article className="flex h-full flex-col gap-1.5 rounded-xl border border-slate-200 bg-white p-3 shadow-sm hover:border-slate-300">
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-medium break-words">{project.name}</h2>
        <StatusBadge status={project.status} />
      </div>
      {project.description && (
        <p className="line-clamp-2 text-sm text-slate-600">{project.description}</p>
      )}
      <div className="mt-auto flex items-center justify-between pt-1 text-xs text-slate-500">
        <span>{t('projects.lines', { count: project.lineCount })}</span>
        <Buildable n={project.buildable} />
      </div>
    </article>
  );
}

/** Riepilogo in cima alla scheda progetto: costruibili e costo stimato. */
export function ProjectStats({ project }: { project: Project }) {
  const { t } = useTranslation();
  const price = useFormatPrice();
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="rounded-xl border border-slate-200 bg-white p-3">
        <div className="text-xs text-slate-500">{t('projects.canBuild')}</div>
        <div className={clsx('text-2xl font-semibold', project.buildable === 0 && 'text-red-600')}>
          {project.buildable ?? '—'}
        </div>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-3">
        <div className="text-xs text-slate-500">{t('projects.costPerBuild')}</div>
        <div className="text-2xl font-semibold">
          {project.lines.length ? price(project.cost.perBuild) : '—'}
        </div>
        {project.cost.missingPrices > 0 && (
          <div className="text-xs text-slate-500">
            {t('projects.missingPrices', { count: project.cost.missingPrices })}
          </div>
        )}
      </div>
    </div>
  );
}

/** Riga della distinta: identica nelle due modalità (in Gestione con azioni a destra). */
export function BomRow({
  line,
  builds = 1,
  actions,
}: {
  line: BomLine;
  builds?: number;
  actions?: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const manage = useMode() === 'manage';
  const price = useFormatPrice();
  const needed = line.quantity * builds;
  const ok = line.item.stock >= needed;
  return (
    <li className="flex items-center gap-3 px-3 py-2 text-sm">
      <div className="size-10 shrink-0 overflow-hidden rounded bg-slate-100">
        {line.item.coverUrl ? (
          <img src={line.item.coverUrl} alt="" className="size-full object-cover" loading="lazy" />
        ) : (
          <ImageIcon className="m-auto size-full p-2.5 text-slate-300" aria-hidden />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <Link
          to={manage ? '/manage/items/$id' : '/items/$id'}
          params={{ id: String(line.item.id) }}
          className="font-medium hover:underline"
        >
          {line.item.name}
        </Link>
        <div className="text-xs text-slate-500">
          {line.note && <span>{line.note} · </span>}
          {t('projects.inStock', {
            qty: formatQty(line.item.stock, i18n.language),
            unit: line.item.unit,
          })}
          {line.unitPrice !== null && ` · ${price(line.unitPrice)}/${line.item.unit}`}
        </div>
      </div>
      <div className="shrink-0 text-right">
        <div className="font-semibold tabular-nums">×{formatQty(line.quantity, i18n.language)}</div>
        {ok ? (
          <Check className="ml-auto size-4 text-brand-700" aria-label={t('projects.available')} />
        ) : (
          <span className="flex items-center gap-0.5 text-xs font-medium text-red-600">
            <TriangleAlert className="size-3.5" aria-hidden />
            {t('projects.short', { qty: formatQty(needed - line.item.stock, i18n.language) })}
          </span>
        )}
      </div>
      {actions}
    </li>
  );
}
