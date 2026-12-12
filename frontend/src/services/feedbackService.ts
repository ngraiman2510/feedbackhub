import type { Page } from '@/types';
import type {
  Feedback,
  FeedbackCreate,
  FeedbackDetail,
  FeedbackListParams,
  FeedbackUpdate,
} from '@/types/feedback';
import api from './api';

export async function listFeedback(
  projectId: number,
  { search, status, category, tag, sentiment, page, pageSize }: FeedbackListParams,
): Promise<Page<Feedback>> {
  const { data } = await api.get<Page<Feedback>>(`/projects/${projectId}/feedback`, {
    // Axios leaves out undefined and null values.
    params: {
      search: search || undefined,
      status,
      category,
      tag: tag || undefined,
      sentiment,
      page,
      page_size: pageSize,
    },
  });
  return data;
}

export async function createFeedback(projectId: number, body: FeedbackCreate): Promise<Feedback> {
  const { data } = await api.post<Feedback>(`/projects/${projectId}/feedback`, body);
  return data;
}

export async function getFeedback(feedbackId: number): Promise<FeedbackDetail> {
  const { data } = await api.get<FeedbackDetail>(`/feedback/${feedbackId}`);
  return data;
}

export async function updateFeedback(
  feedbackId: number,
  body: FeedbackUpdate,
): Promise<FeedbackDetail> {
  const { data } = await api.put<FeedbackDetail>(`/feedback/${feedbackId}`, body);
  return data;
}

export async function deleteFeedback(feedbackId: number): Promise<void> {
  await api.delete(`/feedback/${feedbackId}`);
}

/** Returns the target, which now includes the merged item. */
export async function mergeFeedback(feedbackId: number, targetId: number): Promise<FeedbackDetail> {
  const { data } = await api.post<FeedbackDetail>(`/feedback/${feedbackId}/merge`, {
    target_id: targetId,
  });
  return data;
}
