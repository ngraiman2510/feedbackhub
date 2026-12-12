import {
  keepPreviousData,
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { CATEGORY_OPTIONS, LIMITS, STATUS_OPTIONS } from '@/components/feedback/labels';
import { pendingSentimentInterval } from '@/hooks/useSentiment';
import { toaster } from '@/lib/toaster';
import { getErrorMessage } from '@/services/api';
import {
  createFeedback,
  deleteFeedback,
  getFeedback,
  listFeedback,
  mergeFeedback,
  updateFeedback,
} from '@/services/feedbackService';
import type { SentimentLabel } from '@/types';
import type {
  FeedbackCreate,
  FeedbackDetail,
  FeedbackFilterValues,
  FeedbackListParams,
  FeedbackUpdate,
} from '@/types/feedback';

export const feedbackKeys = {
  lists: ['feedback', 'list'] as const,
  list: (projectId: number, params: FeedbackListParams) =>
    ['feedback', 'list', projectId, params] as const,
  details: ['feedback', 'detail'] as const,
  detail: (feedbackId: number | null) => ['feedback', 'detail', feedbackId] as const,
};

// --- Filters in the URL ---------------------------------------------------------------------

const SENTIMENT_LABELS: SentimentLabel[] = ['positive', 'neutral', 'negative'];

/** Ignores anything in the URL that is not one of the allowed values. */
export function readChoice<T extends string>(
  params: URLSearchParams,
  name: string,
  allowed: readonly T[],
): T | null {
  const value = params.get(name);
  return allowed.find((item) => item === value) ?? null;
}

export const readSentiment = (params: URLSearchParams): SentimentLabel | null =>
  readChoice(params, 'sentiment', SENTIMENT_LABELS);

/** The page number and filters of a list, kept in the URL. Changing a filter returns to page 1. */
export function useListParams() {
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page'));

  const withPage = (nextPage: number): URLSearchParams => {
    const next = new URLSearchParams(params);
    next.set('page', String(nextPage));
    return next;
  };

  return {
    params,
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    /** Null or empty removes a filter. Use `replace` while typing, to keep the history short. */
    setFilters: (changes: Record<string, string | null>, options?: { replace?: boolean }) => {
      const next = new URLSearchParams(params);
      next.delete('page');
      for (const [name, value] of Object.entries(changes)) {
        if (value) next.set(name, value);
        else next.delete(name);
      }
      setParams(next, options);
    },
    clearFilters: () => setParams({}),
    setPage: (nextPage: number) => setParams(withPage(nextPage)),
    /** The address of another page of the same list. */
    getPagePath: (nextPage: number): string => `?${withPage(nextPage).toString()}`,
  };
}

export function useFeedbackFilters() {
  const { params, ...list } = useListParams();
  const filters: FeedbackFilterValues = {
    search: (params.get('search') ?? '').trim().slice(0, LIMITS.search),
    status: readChoice(params, 'status', STATUS_OPTIONS.map((option) => option.value)),
    category: readChoice(params, 'category', CATEGORY_OPTIONS.map((option) => option.value)),
    tag: (params.get('tag') ?? '').trim().slice(0, LIMITS.tag),
    sentiment: readSentiment(params),
  };
  return { ...list, filters, hasFilters: Object.values(filters).some(Boolean) };
}

// --- Queries --------------------------------------------------------------------------------

/** A page of feedback. The previous results stay visible while the next ones load. */
export function useFeedbackList(projectId: number, params: FeedbackListParams) {
  return useQuery({
    queryKey: feedbackKeys.list(projectId, params),
    queryFn: () => listFeedback(projectId, params),
    placeholderData: keepPreviousData,
    refetchInterval: pendingSentimentInterval,
  });
}

/** One item. Pass null, for example for a bad id in the URL, to request nothing. */
export function useFeedbackItem(feedbackId: number | null) {
  return useQuery({
    queryKey: feedbackKeys.detail(feedbackId),
    queryFn: feedbackId === null ? skipToken : () => getFeedback(feedbackId),
    refetchInterval: pendingSentimentInterval,
  });
}

// --- Changes --------------------------------------------------------------------------------

/** Lists and charts that count or show feedback. Only those on screen refetch right away. */
function invalidateLists(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: feedbackKeys.lists });
  void queryClient.invalidateQueries({ queryKey: ['analytics'] });
}

async function storeDetail(queryClient: QueryClient, detail: FeedbackDetail): Promise<void> {
  const queryKey = feedbackKeys.detail(detail.id);
  // A refetch that started before the change would bring back the old values.
  await queryClient.cancelQueries({ queryKey });
  queryClient.setQueryData(queryKey, detail);
}

export function useCreateFeedback(projectId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: FeedbackCreate) => createFeedback(projectId, body),
    onSuccess: () => invalidateLists(queryClient),
  });
}

/**
 * Pass `errorTitle` for controls that save right away. The message then appears even if the person
 * has left the page. Without it, show `error` in the form.
 */
export function useUpdateFeedback(feedbackId: number, errorTitle?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    // One at a time, so a slow earlier response cannot replace a newer one.
    scope: { id: `feedback-${feedbackId}` },
    mutationFn: (changes: FeedbackUpdate) => updateFeedback(feedbackId, changes),
    onSuccess: async (detail) => {
      await storeDetail(queryClient, detail);
      invalidateLists(queryClient);
    },
    onError: (error) => {
      if (errorTitle) {
        toaster.error({ title: errorTitle, description: getErrorMessage(error) });
      }
    },
  });
}

/** Other open items can change too, because merged items point at each other. */
function markDetailsStale(queryClient: QueryClient): void {
  // Not refetched now: the page on screen is about to close.
  void queryClient.invalidateQueries({ queryKey: feedbackKeys.details, refetchType: 'none' });
}

export function useDeleteFeedback() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteFeedback,
    onSuccess: () => {
      markDetailsStale(queryClient);
      invalidateLists(queryClient);
    },
  });
}

export function useMergeFeedback(feedbackId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (targetId: number) => mergeFeedback(feedbackId, targetId),
    onSuccess: async (target) => {
      markDetailsStale(queryClient);
      await storeDetail(queryClient, target);
      invalidateLists(queryClient);
    },
  });
}
