import { AnimatedList } from '@/components/ui/AnimatedList';
import { ErrorState } from '@/components/ui/ErrorState';
import { GlassCard } from '@/components/ui/GlassCard';
import { useAnalyticsSummary } from '@/hooks/useAnalytics';
import type { AnalyticsScope, DateRange } from '@/types/analytics';
import { formatCount, formatRating } from './dateRange';
import { StatCard } from './StatCard';

interface StatCardsProps {
  scope: AnalyticsScope;
  range: DateRange;
}

export function StatCards({ scope, range }: StatCardsProps) {
  const { data, error, isPlaceholderData, isFetching, refetch } = useAnalyticsSummary(scope, range);
  if (!data && error) {
    return (
      <GlassCard interactive={false}>
        <ErrorState
          title="The totals could not be loaded"
          error={error}
          onRetry={() => void refetch()}
          isRetrying={isFetching}
        />
      </GlassCard>
    );
  }

  const count = (value: number | undefined) => (value === undefined ? value : formatCount(value));
  const average = data?.average_rating;
  // The overview has no single inbox to open, so its cards carry no links.
  const link = (path: string, text: string) =>
    scope === 'all' ? undefined : { to: `/projects/${scope}/${path}`, text };
  return (
    <AnimatedList
      aria-label="Totals"
      display="grid"
      gridTemplateColumns={{ base: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' }}
    >
      <StatCard
        label="Feedback"
        value={count(data?.feedback_count)}
        link={link('feedback', 'Open the inbox')}
        isStale={isPlaceholderData}
      />
      <StatCard
        label="Reviews"
        value={count(data?.review_count)}
        link={link('reviews', 'See reviews')}
        isStale={isPlaceholderData}
      />
      <StatCard
        label="Form responses"
        value={count(data?.response_count)}
        link={link('forms', 'See forms')}
        isStale={isPlaceholderData}
      />
      <StatCard
        label="Average rating"
        value={average === null ? '–' : average === undefined ? average : formatRating(average)}
        note={average === null ? 'No reviews in these dates' : 'out of 5'}
        isStale={isPlaceholderData}
      />
    </AnimatedList>
  );
}
