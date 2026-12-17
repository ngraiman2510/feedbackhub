import { useAnalyticsCategories } from '@/hooks/useAnalytics';
import type { AnalyticsScope, DateRange } from '@/types/analytics';
import { ChartCard } from './ChartCard';
import { ChartTable } from './ChartTable';
import { CATEGORY_NAMES } from './chartTheme';
import { formatCount, formatShare } from './dateRange';
import { HorizontalBars } from './HorizontalBars';

interface CategoryChartProps {
  scope: AnalyticsScope;
  range: DateRange;
}

export function CategoryChart({ scope, range }: CategoryChartProps) {
  const query = useAnalyticsCategories(scope, range);
  return (
    <ChartCard title="Categories" query={query}>
      {({ items }) => {
        const total = items.reduce((sum, { count }) => sum + count, 0);
        if (total === 0) return 'No feedback came in during these dates.';
        const [first, second] = items;
        const isTied = first.count === second?.count;
        return {
          summary: isTied
            ? `${formatCount(total)} in total, with no single leader.`
            : `${CATEGORY_NAMES[first.category]} leads with ${formatShare(first.count, total)} of ${formatCount(total)}.`,
          chart: (
            <HorizontalBars
              label="Feedback by category"
              items={items.map(({ category, count }) => ({
                id: category,
                name: CATEGORY_NAMES[category],
                value: count,
                detail: `${formatShare(count, total)} of feedback`,
              }))}
            />
          ),
          table: (
            <ChartTable
              caption="Feedback by category"
              headers={['Category', 'Feedback', 'Share']}
              rows={items.map(({ category, count }) => ({
                id: category,
                cells: [CATEGORY_NAMES[category], formatCount(count), formatShare(count, total)],
              }))}
            />
          ),
        };
      }}
    </ChartCard>
  );
}
