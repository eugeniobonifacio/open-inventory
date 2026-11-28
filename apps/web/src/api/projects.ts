import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  BomLineInput,
  BomLineUpdateInput,
  ConsumeInput,
  ConsumePlan,
  Project,
  ProjectInput,
  ProjectSummary,
} from '@open-inventory/shared';
import { api, json } from './client';
import { keys } from './hooks';

/** Sotto 'items': giacenze e prezzi dei componenti cambiano disponibilità e costi dei progetti. */
export const projectKeys = {
  all: ['items', 'projects'] as const,
  one: (id: number) => ['items', 'projects', id] as const,
  plan: (id: number, builds: number) => ['items', 'projects', id, 'plan', builds] as const,
};

export const useProjects = () =>
  useQuery({ queryKey: projectKeys.all, queryFn: () => api<ProjectSummary[]>('/projects') });

export const useProject = (id: number) =>
  useQuery({ queryKey: projectKeys.one(id), queryFn: () => api<Project>(`/projects/${id}`) });

export const usePlan = (id: number, builds: number, enabled = true) =>
  useQuery({
    queryKey: projectKeys.plan(id, builds),
    queryFn: () => api<ConsumePlan>(`/projects/${id}/plan?builds=${builds}`),
    enabled: enabled && builds > 0,
    placeholderData: keepPreviousData,
  });

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: keys.items });
}

export function useSaveProject() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, data }: { id?: number; data: ProjectInput }) =>
      id
        ? api<Project>(`/projects/${id}`, json('PUT', data))
        : api<Project>('/projects', json('POST', data)),
    onSuccess: invalidate,
  });
}

export function useDeleteProject() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/projects/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}

export function useAddLine(projectId: number) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (data: BomLineInput) =>
      api<Project>(`/projects/${projectId}/lines`, json('POST', data)),
    onSuccess: invalidate,
  });
}

export function useUpdateLine(projectId: number) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: BomLineUpdateInput }) =>
      api<Project>(`/projects/${projectId}/lines/${id}`, json('PUT', data)),
    onSuccess: invalidate,
  });
}

export function useRemoveLine(projectId: number) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: number) =>
      api<Project>(`/projects/${projectId}/lines/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}

export function useConsume(projectId: number) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (data: ConsumeInput) =>
      api<{ movements: number; project: Project }>(
        `/projects/${projectId}/consume`,
        json('POST', data),
      ),
    onSuccess: invalidate,
  });
}
