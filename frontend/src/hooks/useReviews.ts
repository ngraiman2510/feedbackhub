import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { readChoice, readSentiment, useListParams } from '@/hooks/useFeedback';
import { projectKeys } from '@/hooks/useProjects';
import { pendingSentimentInterval } from '@/hooks/useSentiment';
import { deleteReview, listReviews, updateReviewStatus } from '@/services/reviewService';
import type { ReviewStatus } from '@/types';
import type { ReviewFilterValues, ReviewListParams } from '@/types/review';

export const reviewKeys = {
  lists: ['reviews', 'list'] as const,
  list: (projectId: number, params: ReviewListParams) =>
    ['reviews', 'list', projectId, params] as const,
};

const STATUSES: ReviewStatus[] = ['pending', 'approved', 'rejected'];
const RATINGS = ['1', '2', '3', '4', '5'];

export function useReviewFilters() {
  const { params, ...list } = useListParams();
  const rating = readChoice(params, 'rating', RATINGS);
  const filters: ReviewFilterValues = {
    status: readChoice(params, 'status', STATUSES),
    rating: rating === null ? null : Number(rating),
    sentiment: readSentiment(params),
  };
  return { ...list, filters, hasFilters: Object.values(filters).some(Boolean) };
}

/** A page of reviews. The previous results stay visible while the next ones load. */
export function useReviewList(projectId: number, params: ReviewListParams) {
  return useQuery({
    queryKey: reviewKeys.list(projectId, params),
    queryFn: () => listReviews(projectId, params),
    placeholderData: keepPreviousData,
    refetchInterval: pendingSentimentInterval,
  });
}

/**
 * Refreshes what a moderated review appears in. The returned promise covers the visible list, so
 * a button stays busy until the list shows the result.
 */
function useRefreshReviews(): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    void queryClient.invalidateQueries({ queryKey: ['analytics'] });
    void queryClient.invalidateQueries({ queryKey: projectKeys.publicPages });
    // A refetch that started before the change is cancelled by the new one.
    await queryClient.invalidateQueries({ queryKey: reviewKeys.lists });
  };
}

export function useUpdateReviewStatus() {
  const refresh = useRefreshReviews();
  return useMutation({
    mutationFn: ({ reviewId, status }: { reviewId: number; status: ReviewStatus }) =>
      updateReviewStatus(reviewId, status),
    onSuccess: refresh,
  });
}

export function useDeleteReview() {
  const refresh = useRefreshReviews();
  return useMutation({ mutationFn: deleteReview, onSuccess: refresh });
}
