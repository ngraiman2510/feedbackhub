import type { Page, SentimentResult } from '@/types';

export interface SentimentRetryResult {
  /** How many failed items will be analyzed again. */
  queued: number;
}

/** Any item the API returns with a sentiment: feedback, a review, or a form response. */
export interface ItemWithSentiment {
  id: number;
  sentiment: SentimentResult | null;
}

/** The part of a React Query `Query` that `pendingSentimentInterval` reads. */
export interface SentimentQuery {
  state: { data: Page<ItemWithSentiment> | ItemWithSentiment | undefined };
}
