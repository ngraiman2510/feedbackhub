import type { DateRange, TrendPoint } from '@/types/analytics';

/** A day, or a week of days added together. */
export type ChartPoint = DateRange & Omit<TrendPoint, 'date'>;

/** Above this, daily lines are too dense to read on a phone. */
const MAX_DAILY_POINTS = 120;

/** Weeks count back from the last day, so only the first one can be shorter than 7 days. */
export function groupPoints(points: TrendPoint[]): {
  chartPoints: ChartPoint[];
  unit: 'day' | 'week';
} {
  const isWeekly = points.length > MAX_DAILY_POINTS;
  const size = isWeekly ? 7 : 1;
  const chartPoints: ChartPoint[] = [];
  for (let end = points.length; end > 0; end -= size) {
    const days = points.slice(Math.max(0, end - size), end);
    const sum = (key: Exclude<keyof TrendPoint, 'date'>) =>
      days.reduce((total, day) => total + day[key], 0);
    chartPoints.unshift({
      from: days[0].date,
      to: days[days.length - 1].date,
      feedback_count: sum('feedback_count'),
      positive: sum('positive'),
      neutral: sum('neutral'),
      negative: sum('negative'),
    });
  }
  return { chartPoints, unit: isWeekly ? 'week' : 'day' };
}
