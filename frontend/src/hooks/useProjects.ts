import {
  keepPreviousData,
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  createProject,
  deleteProject,
  getProject,
  getPublicProject,
  listProjects,
  updateProject,
} from '@/services/projectService';
import type { ProjectUpdate } from '@/types/project';

export const projectKeys = {
  lists: ['projects', 'list'] as const,
  list: (page: number, pageSize: number) => ['projects', 'list', page, pageSize] as const,
  detail: (projectId: number | null) => ['projects', 'detail', projectId] as const,
  publicPages: ['public-project'] as const,
  publicPage: (slug: string) => ['public-project', slug] as const,
};

/** The user's projects, newest first. The previous page stays visible while the next one loads. */
export function useProjects(page = 1, pageSize = 20) {
  return useQuery({
    queryKey: projectKeys.list(page, pageSize),
    queryFn: () => listProjects(page, pageSize),
    placeholderData: keepPreviousData,
  });
}

/** One project. Pass null, for example for a bad id in the URL, to request nothing. */
export function useProject(projectId: number | null) {
  return useQuery({
    queryKey: projectKeys.detail(projectId),
    queryFn: projectId === null ? skipToken : () => getProject(projectId),
  });
}

export function usePublicProject(slug: string) {
  return useQuery({
    queryKey: projectKeys.publicPage(slug),
    queryFn: () => getPublicProject(slug),
    // Owners open this page to check an edit or a newly approved review.
    staleTime: 0,
  });
}

export function useCreateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createProject,
    onSuccess: (project) => {
      queryClient.setQueryData(projectKeys.detail(project.id), project);
      void queryClient.invalidateQueries({ queryKey: projectKeys.lists });
    },
  });
}

export function useUpdateProject(projectId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (changes: ProjectUpdate) => updateProject(projectId, changes),
    onSuccess: (project) => {
      queryClient.setQueryData(projectKeys.detail(projectId), project);
      void queryClient.invalidateQueries({ queryKey: projectKeys.lists });
      // Every slug, because the page at the old address has gone too.
      void queryClient.invalidateQueries({ queryKey: projectKeys.publicPages });
    },
  });
}

export function useDeleteProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteProject,
    onSuccess: (_data, projectId) => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.lists });
      void queryClient.invalidateQueries({ queryKey: projectKeys.publicPages });
      // Marked stale but not refetched: the open settings page would only get a 404.
      void queryClient.invalidateQueries({
        queryKey: projectKeys.detail(projectId),
        refetchType: 'none',
      });
    },
  });
}
