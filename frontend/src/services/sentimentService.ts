import type { SentimentRetryResult } from '@/types/sentiment';
import api from './api';

export async function retryFailedSentiment(projectId: number): Promise<SentimentRetryResult> {
  const { data } = await api.post<SentimentRetryResult>(`/projects/${projectId}/sentiment/retry`);
  return data;
}
