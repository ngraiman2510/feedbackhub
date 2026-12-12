import type { ReviewStatus, SentimentLabel, SentimentResult } from '@/types';

export interface Review {
  id: number;
  project_id: number;
  rating: number;
  comment: string;
  reviewer_name: string | null;
  status: ReviewStatus;
  sentiment: SentimentResult | null;
  created_at: string;
}

/** What the list can be narrowed by. Null means no filter. */
export interface ReviewFilterValues {
  status: ReviewStatus | null;
  rating: number | null;
  sentiment: SentimentLabel | null;
}

export interface ReviewListParams extends ReviewFilterValues {
  page: number;
  pageSize: number;
}
