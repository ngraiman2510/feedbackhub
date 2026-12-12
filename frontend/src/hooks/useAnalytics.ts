import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useEffect } from 'react';
import { useProject, useProjects } from '@/hooks/useProjects';
import { getCategories, getForms, getSummary, getTrends } from '@/services/analyticsService';
import type { DateRange } from '@/types/analytics';
import type { Project } from '@/types/project';

const POLL_INTERVAL_MS = 5_000;
const MAX_POLLS = 12;
/** The most the API returns in one page. */
const PROJECT_LIMIT = 100;

type Report = 'summary' | 'trends' | 'categories' | 'forms';

export const analyticsKeys = {
  project: (projectId: number) => ['analytics', projectId] as const,
  report: (projectId: number, report: Report, { from, to }: DateRange) =>
    ['analytics', projectId, report, from, to] as const,
};

function useReport<T>(
  report: Report,
  fetchReport: (projectId: number, range: DateRange) => Promise<T>,
  projectId: number,
  range: DateRange,
) {
  return useQuery<T>({
    queryKey: analyticsKeys.report(projectId, report, range),
    queryFn: () => fetchReport(projectId, range),
    // Work on other pages changes these numbers, so check again on every visit.
    staleTime: 0,
    // Keep the charts in place while new dates load, but never show another project's numbers.
    placeholderData: (previous, query) =>
      query?.queryKey[1] === projectId ? keepPreviousData(previous) : undefined,
  });
}

export const useAnalyticsSummary = (projectId: number, range: DateRange) =>
  useReport('summary', getSummary, projectId, range);

export const useAnalyticsTrends = (projectId: number, range: DateRange) =>
  useReport('trends', getTrends, projectId, range);

export const useAnalyticsCategories = (projectId: number, range: DateRange) =>
  useReport('categories', getCategories, projectId, range);

export const useAnalyticsForms = (projectId: number, range: DateRange) =>
  useReport('forms', getForms, projectId, range);

/** Refreshes a project's numbers every 5 seconds while sentiment is pending, for one minute. */
export function usePendingSentimentRefresh(projectId: number, hasPending: boolean): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!hasPending) return;
    let polls = 0;
    const timer = setInterval(() => {
      polls += 1;
      if (polls >= MAX_POLLS) clearInterval(timer);
      void queryClient.invalidateQueries(
        { queryKey: analyticsKeys.project(projectId) },
        // Let a slow request finish instead of starting it again.
        { cancelRefetch: false },
      );
    }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [queryClient, projectId, hasPending]);
}

const isNotFound = (error: unknown): boolean =>
  isAxiosError(error) && error.response?.status === 404;

export interface ProjectChoices {
  /** Newest first. Empty while loading. */
  projects: Project[];
  /** True if the account has more projects than `projects` holds. */
  hasMore: boolean;
  /** The first wanted project that exists. Null if none of them do. */
  wanted: Project | null;
  /** The first id does not exist, or belongs to another account. */
  isFirstMissing: boolean;
  isLoading: boolean;
  error: Error | null;
  retry: () => void;
  isRetrying: boolean;
}

/** Loads the project list and finds the first of two saved ids that this account can still open. */
export function useProjectChoices(
  firstId: number | null,
  secondId: number | null = null,
): ProjectChoices {
  const list = useProjects(1, PROJECT_LIMIT);
  const projects = list.data?.items ?? [];
  const hasMore = list.data !== undefined && list.data.total > projects.length;

  const findInList = (id: number | null) => projects.find((project) => project.id === id);
  // Only an account with more projects than fit in the list needs a separate request.
  const toLookUp = (id: number | null) => (hasMore && !findInList(id) ? id : null);
  const first = useProject(toLookUp(firstId));
  const firstProject = findInList(firstId) ?? first.data ?? null;
  const second = useProject(firstProject || first.isLoading ? null : toLookUp(secondId));

  const queries = [list, first, second];
  const failed = queries.find(
    (query) => query.error && query.data === undefined && !isNotFound(query.error),
  );
  const isLoading = queries.some((query) => query.isLoading);
  return {
    projects,
    hasMore,
    wanted: firstProject ?? findInList(secondId) ?? second.data ?? null,
    isFirstMissing: firstId !== null && !firstProject && !isLoading && !failed,
    isLoading,
    error: failed?.error ?? null,
    retry: () => void failed?.refetch(),
    isRetrying: failed?.isFetching ?? false,
  };
}
