import { getRouteApi, Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { ArrowLeftRight, Wrench } from 'lucide-react';
import { useProject } from '../../api/projects';
import { BomRow, ProjectStats, StatusBadge } from '../../components/Projects';
import { EmptyState, PageHeader, Spinner } from '../../components/ui';

const route = getRouteApi('/projects/$id');

/** Scheda progetto in sola lettura (Consulta). */
export function ProjectPage() {
  const { t } = useTranslation();
  const { id } = route.useParams();
  const project = useProject(Number(id));
  if (project.isPending) return <Spinner />;
  if (project.isError) return <EmptyState>{t('projects.notFound')}</EmptyState>;
  const p = project.data;

  return (
    <article className="space-y-4">
      <PageHeader
        title={p.name}
        actions={
          <Link
            to="/manage/projects/$id"
            params={{ id }}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-manage-500/40 bg-manage-50 px-3.5 py-2 text-sm font-medium text-manage-700 hover:bg-manage-100"
          >
            <Wrench className="size-4" aria-hidden />
            {t('common.edit')}
          </Link>
        }
      >
        <div className="mt-1">
          <StatusBadge status={p.status} />
        </div>
      </PageHeader>
      {p.description && <p className="whitespace-pre-wrap text-slate-700">{p.description}</p>}
      <ProjectStats project={p} />
      <section>
        <h2 className="mb-2 text-sm font-semibold text-slate-500 uppercase">{t('projects.bom')}</h2>
        {p.lines.length === 0 ? (
          <EmptyState>{t('projects.emptyBom')}</EmptyState>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {p.lines.map((l) => (
              <BomRow key={l.id} line={l} />
            ))}
          </ul>
        )}
      </section>
      <Link
        to="/movements"
        search={{ proj: p.id }}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:underline"
      >
        <ArrowLeftRight className="size-4" aria-hidden />
        {t('projects.movements')} →
      </Link>
    </article>
  );
}
