import type {
  AnalyticsCategories,
  AnalyticsForms,
  AnalyticsSummary,
  AnalyticsTrends,
  DateRange,
} from '@/types/analytics';
import api from './api';

async function getAnalytics<T>(report: string, projectId: number, { from, to }: DateRange) {
  const { data } = await api.get<T>(`/projects/${projectId}/analytics/${report}`, {
    params: { from, to },
  });
  return data;
}

export const getSummary = (projectId: number, range: DateRange): Promise<AnalyticsSummary> =>
  getAnalytics('summary', projectId, range);

export const getTrends = (projectId: number, range: DateRange): Promise<AnalyticsTrends> =>
  getAnalytics('trends', projectId, range);

export const getCategories = (projectId: number, range: DateRange): Promise<AnalyticsCategories> =>
  getAnalytics('categories', projectId, range);

export const getForms = (projectId: number, range: DateRange): Promise<AnalyticsForms> =>
  getAnalytics('forms', projectId, range);
