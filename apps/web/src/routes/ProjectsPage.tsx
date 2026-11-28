import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { useProjects, useSaveProject } from '../api/projects';
import { useMode } from '../components/mode';
import { ProjectCard } from '../components/Projects';
import { Button, EmptyState, inputClass, PageHeader, Spinner } from '../components/ui';
import { errorMessage } from '../lib/errors';

/** Elenco progetti: in Consulta solo lettura, in Gestione anche creazione. */
export function ProjectsPage() {
  const { t } = useTranslation();
  const manage = useMode() === 'manage';
  const projects = useProjects();

  return (
    <section className="space-y-3">
      <PageHeader title={t('nav.projects')} />
      {manage && <NewProject />}
      {projects.isPending ? (
        <Spinner />
      ) : projects.isError ? (
        <EmptyState>{t('errors.generic')}</EmptyState>
      ) : projects.data.length === 0 ? (
        <EmptyState>{manage ? t('projects.emptyManage') : t('projects.empty')}</EmptyState>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {projects.data.map((p) => (
            <li key={p.id}>
              <Link
                to={manage ? '/manage/projects/$id' : '/projects/$id'}
                params={{ id: String(p.id) }}
                className="block h-full"
              >
                <ProjectCard project={p} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function NewProject() {
  const { t } = useTranslation();
  const save = useSaveProject();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    save.mutate(
      { data: { name } },
      {
        onSuccess: (p) =>
          void navigate({ to: '/manage/projects/$id', params: { id: String(p.id) } }),
      },
    );
  };
  return (
    <form onSubmit={submit} className="space-y-1">
      <div className="flex gap-2">
        <input
          className={inputClass}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('projects.namePlaceholder')}
          aria-label={t('projects.new')}
        />
        <Button type="submit" variant="primary" loading={save.isPending} disabled={!name.trim()}>
          <Plus className="size-4" aria-hidden />
          <span className="sr-only sm:not-sr-only">{t('projects.new')}</span>
        </Button>
      </div>
      {save.isError && <p className="text-sm text-red-600">{errorMessage(t, save.error)}</p>}
    </form>
  );
}
