import { AnimatedList } from '@/components/ui/AnimatedList';
import { ErrorState } from '@/components/ui/ErrorState';
import { GlassCard } from '@/components/ui/GlassCard';
import { useAnalyticsSummary } from '@/hooks/useAnalytics';
import type { DateRange } from '@/types/analytics';
import { formatCount } from './dateRange';
import { StatCard } from './StatCard';

interface StatCardsProps {
  projectId: number;
  range: DateRange;
}

const rating = new Intl.NumberFormat(undefined, {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export function StatCards({ projectId, range }: StatCardsProps) {
  const { data, error, isPlaceholderData, isFetching, refetch } = useAnalyticsSummary(
    projectId,
    range,
  );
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
  const project = `/projects/${projectId}`;
  return (
    <AnimatedList
      aria-label="Totals"
      display="grid"
      gridTemplateColumns={{ base: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' }}
    >
      <StatCard
        label="Feedback"
        value={count(data?.feedback_count)}
        link={{ to: `${project}/feedback`, text: 'Open the inbox' }}
        isStale={isPlaceholderData}
      />
      <StatCard
        label="Reviews"
        value={count(data?.review_count)}
        link={{ to: `${project}/reviews`, text: 'See reviews' }}
        isStale={isPlaceholderData}
      />
      <StatCard
        label="Form responses"
        value={count(data?.response_count)}
        link={{ to: `${project}/forms`, text: 'See forms' }}
        isStale={isPlaceholderData}
      />
      <StatCard
        label="Average rating"
        value={average === null ? '–' : average === undefined ? average : rating.format(average)}
        note={average === null ? 'No reviews in these dates' : 'out of 5'}
        isStale={isPlaceholderData}
      />
    </AnimatedList>
  );
}
