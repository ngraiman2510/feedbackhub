import type { Page, ReviewStatus } from '@/types';
import type { Review, ReviewListParams } from '@/types/review';
import api from './api';

export async function listReviews(
  projectId: number,
  { status, rating, sentiment, page, pageSize }: ReviewListParams,
): Promise<Page<Review>> {
  const { data } = await api.get<Page<Review>>(`/projects/${projectId}/reviews`, {
    // Axios leaves out null values.
    params: { status, rating, sentiment, page, page_size: pageSize },
  });
  return data;
}

export async function updateReviewStatus(reviewId: number, status: ReviewStatus): Promise<Review> {
  const { data } = await api.put<Review>(`/reviews/${reviewId}/status`, { status });
  return data;
}

export async function deleteReview(reviewId: number): Promise<void> {
  await api.delete(`/reviews/${reviewId}`);
}
