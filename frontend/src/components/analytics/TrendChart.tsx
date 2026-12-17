import { useAnalyticsTrends } from '@/hooks/useAnalytics';
import type { AnalyticsScope, DateRange } from '@/types/analytics';
import { ChartCard } from './ChartCard';
import { ChartTable } from './ChartTable';
import { CHART_COLORS } from './chartTheme';
import { DailyAreaChart } from './DailyAreaChart';
import { formatCount, formatDate } from './dateRange';
import { groupPoints } from './trendPoints';

interface TrendChartProps {
  scope: AnalyticsScope;
  range: DateRange;
}

export function TrendChart({ scope, range }: TrendChartProps) {
  const query = useAnalyticsTrends(scope, range);
  return (
    <ChartCard title="Feedback over time" query={query}>
      {({ points }) => {
        const { chartPoints, unit } = groupPoints(points);
        const total = points.reduce((sum, point) => sum + point.feedback_count, 0);
        if (total === 0) return 'No feedback came in during these dates.';
        const busiest = points.reduce((best, point) =>
          point.feedback_count > best.feedback_count ? point : best,
        );
        const sentences = [`${formatCount(total)} in total.`];
        if (points.length > 1) {
          const peak = formatCount(busiest.feedback_count);
          sentences.push(`The most in one day was ${peak}, on ${formatDate(busiest.date)}.`);
        }
        if (unit === 'week') {
          sentences.push('The chart counts by week, and the first week may be shorter.');
        }
        return {
          summary: sentences.join(' '),
          chart: (
            <DailyAreaChart
              label={`Feedback received each ${unit}`}
              points={chartPoints}
              dataKey="feedback_count"
              color={CHART_COLORS.series}
              height={300}
              getTooltipRows={({ feedback_count }) => [
                { name: 'feedback', value: formatCount(feedback_count), token: 'brand.solid' },
              ]}
            />
          ),
          table: (
            <ChartTable
              caption="Feedback received each day"
              headers={['Date (UTC)', 'Feedback']}
              rows={points.map(({ date, feedback_count }) => ({
                id: date,
                cells: [formatDate(date), formatCount(feedback_count)],
              }))}
            />
          ),
        };
      }}
    </ChartCard>
  );
}
