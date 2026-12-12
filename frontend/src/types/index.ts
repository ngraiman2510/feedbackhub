// Types shared by more than one module. Module-specific types go in that module's own file.

export type FormPurpose = 'feedback' | 'review' | 'survey';
export type FieldType = 'short_text' | 'long_text' | 'rating' | 'multiple_choice' | 'email';
export type FeedbackCategory = 'feature' | 'bug' | 'improvement';
export type FeedbackStatus =
  | 'new'
  | 'under_review'
  | 'planned'
  | 'in_progress'
  | 'shipped'
  | 'declined';
export type ReviewStatus = 'pending' | 'approved' | 'rejected';
export type SentimentStatus = 'pending' | 'completed' | 'failed';
export type SentimentLabel = 'positive' | 'neutral' | 'negative';

export interface SentimentResult {
  status: SentimentStatus;
  label: SentimentLabel | null;
  score: number | null;
}

/** Every paginated list endpoint returns this shape. */
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface ApiError {
  detail: string;
  code: string;
}

/** One entry of FastAPI's 422 `detail` array. */
export interface ValidationErrorItem {
  loc: (string | number)[];
  msg: string;
  type: string;
}

export interface User {
  id: number;
  email: string;
  full_name: string | null;
  is_active: boolean;
  is_verified: boolean;
  oauth_provider: string | null;
  created_at: string;
}

export interface AuthTokens {
  access_token: string;
  refresh_token: string;
}
