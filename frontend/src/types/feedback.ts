import type { FeedbackCategory, FeedbackStatus, SentimentLabel, SentimentResult } from '@/types';

export interface Feedback {
  id: number;
  project_id: number;
  title: string;
  description: string;
  category: FeedbackCategory;
  status: FeedbackStatus;
  tags: string[];
  submitter_name: string | null;
  submitter_email: string | null;
  merged_into_id: number | null;
  merged_count: number;
  sentiment: SentimentResult | null;
  created_at: string;
  updated_at: string | null;
}

export interface MergedItem {
  id: number;
  title: string;
  created_at: string;
}

export interface FeedbackDetail extends Feedback {
  merged_items: MergedItem[];
}

/** What the inbox can be narrowed by. Null means no filter. */
export interface FeedbackFilterValues {
  search: string;
  status: FeedbackStatus | null;
  category: FeedbackCategory | null;
  tag: string;
  sentiment: SentimentLabel | null;
}

export interface FeedbackListParams extends FeedbackFilterValues {
  page: number;
  pageSize: number;
}

export interface FeedbackCreate {
  title: string;
  description?: string;
  category: FeedbackCategory;
  status?: FeedbackStatus;
  tags?: string[];
  submitter_name?: string;
  submitter_email?: string;
}

/** Fields left out stay unchanged. `tags` replaces the whole list. */
export interface FeedbackUpdate {
  title?: string;
  description?: string;
  category?: FeedbackCategory;
  status?: FeedbackStatus;
  tags?: string[];
}
