import type {
  AnalyticsCategories,
  AnalyticsForms,
  AnalyticsProjects,
  AnalyticsRatings,
  AnalyticsScope,
  AnalyticsSummary,
  AnalyticsTrends,
  DateRange,
} from '@/types/analytics';
import api from './api';

/** The most projects the overview asks for in one page. */
export const PROJECT_PAGE_SIZE = 100;

const reportUrl = (scope: AnalyticsScope, report: string): string =>
  scope === 'all' ? `/analytics/${report}` : `/projects/${scope}/analytics/${report}`;

async function getAnalytics<T>(
  report: string,
  scope: AnalyticsScope,
  { from, to }: DateRange,
  params: Record<string, number> = {},
) {
  const { data } = await api.get<T>(reportUrl(scope, report), { params: { from, to, ...params } });
  return data;
}

export const getSummary = (scope: AnalyticsScope, range: DateRange): Promise<AnalyticsSummary> =>
  getAnalytics('summary', scope, range);

export const getTrends = (scope: AnalyticsScope, range: DateRange): Promise<AnalyticsTrends> =>
  getAnalytics('trends', scope, range);

export const getCategories = (
  scope: AnalyticsScope,
  range: DateRange,
): Promise<AnalyticsCategories> => getAnalytics('categories', scope, range);

export const getRatings = (scope: AnalyticsScope, range: DateRange): Promise<AnalyticsRatings> =>
  getAnalytics('ratings', scope, range);

export const getForms = (projectId: number, range: DateRange): Promise<AnalyticsForms> =>
  getAnalytics('forms', projectId, range);

/** The busiest projects first, up to PROJECT_PAGE_SIZE of them. */
export const getProjectActivity = (range: DateRange): Promise<AnalyticsProjects> =>
  getAnalytics('projects', 'all', range, { page_size: PROJECT_PAGE_SIZE });
