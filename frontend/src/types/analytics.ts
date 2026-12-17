import type { FeedbackCategory, FormPurpose, SentimentLabel } from '@/types';

/** Inclusive UTC dates, as YYYY-MM-DD. */
export interface DateRange {
  from: string;
  to: string;
}

export interface SentimentTotals extends Record<SentimentLabel, number> {
  pending: number;
  failed: number;
}

export interface AnalyticsSummary extends DateRange {
  feedback_count: number;
  /** Leaves out rejected reviews, as the average does. */
  review_count: number;
  response_count: number;
  average_rating: number | null;
  sentiment: SentimentTotals;
}

export interface TrendPoint extends Record<SentimentLabel, number> {
  date: string;
  feedback_count: number;
}

export interface AnalyticsTrends extends DateRange {
  /** One for every day in the range, oldest first. */
  points: TrendPoint[];
}

export interface CategoryCount {
  category: FeedbackCategory;
  count: number;
}

export interface AnalyticsCategories extends DateRange {
  /** All categories, most used first. */
  items: CategoryCount[];
}

export interface FormResponseCount {
  form_id: number;
  title: string;
  purpose: FormPurpose;
  response_count: number;
}

export interface AnalyticsForms extends DateRange {
  /** Every form in the project, most responses first. */
  items: FormResponseCount[];
}

/** One project's id, or every project the user owns. */
export type AnalyticsScope = number | 'all';

export interface RatingCount {
  /** From 1 to 5. */
  rating: number;
  count: number;
}

export interface AnalyticsRatings extends DateRange {
  /** Every rating from 5 down to 1. Leaves out rejected reviews. */
  items: RatingCount[];
}

export type SentimentCounts = Record<SentimentLabel, number>;

export interface ProjectActivity {
  project_id: number;
  name: string;
  feedback_count: number;
  review_count: number;
  response_count: number;
  average_rating: number | null;
  sentiment: SentimentCounts;
}

export interface AnalyticsProjects extends DateRange {
  /** Busiest first. */
  items: ProjectActivity[];
  total: number;
  page: number;
  page_size: number;
}
