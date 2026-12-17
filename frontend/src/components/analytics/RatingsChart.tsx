import { useAnalyticsRatings } from '@/hooks/useAnalytics';
import type { AnalyticsScope, DateRange } from '@/types/analytics';
import { ChartCard } from './ChartCard';
import { ChartTable } from './ChartTable';
import { formatCount, formatRating, formatShare } from './dateRange';
import { HorizontalBars } from './HorizontalBars';

interface RatingsChartProps {
  scope: AnalyticsScope;
  range: DateRange;
}

const stars = (rating: number): string => `${rating} ${rating === 1 ? 'star' : 'stars'}`;

/** How many reviews gave each rating, 5 stars at the top. */
export function RatingsChart({ scope, range }: RatingsChartProps) {
  const query = useAnalyticsRatings(scope, range);
  return (
    <ChartCard title="Ratings" query={query}>
      {({ items }) => {
        const total = items.reduce((sum, { count }) => sum + count, 0);
        if (total === 0) return 'No reviews came in during these dates.';
        const points = items.reduce((sum, { rating, count }) => sum + rating * count, 0);
        const top = items.reduce((best, item) => (item.count > best.count ? item : best));
        const isTied = items.filter(({ count }) => count === top.count).length > 1;
        const reviews = `${formatCount(total)} ${total === 1 ? 'review' : 'reviews'}`;
        const average = `An average of ${formatRating(points / total)} from ${reviews}.`;
        return {
          summary: isTied
            ? `${average} No single rating is the most common.`
            : `${average} The most common rating is ${stars(top.rating)}, with ${formatShare(top.count, total)}.`,
          chart: (
            <HorizontalBars
              label="Reviews by rating"
              items={items.map(({ rating, count }) => ({
                id: String(rating),
                name: stars(rating),
                value: count,
                detail: `${formatShare(count, total)} of reviews`,
              }))}
            />
          ),
          table: (
            <ChartTable
              caption="Reviews by rating"
              headers={['Rating', 'Reviews', 'Share']}
              rows={items.map(({ rating, count }) => ({
                id: rating,
                cells: [stars(rating), formatCount(count), formatShare(count, total)],
              }))}
            />
          ),
        };
      }}
    </ChartCard>
  );
}
