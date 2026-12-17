import { Flex, HStack, Icon, Stack, Text } from '@chakra-ui/react';
import { Clock, TriangleAlert } from 'lucide-react';
import { RetrySentimentButton } from '@/components/sentiment/RetrySentimentButton';
import { useAnalyticsSummary } from '@/hooks/useAnalytics';
import type { AnalyticsScope, DateRange, SentimentTotals } from '@/types/analytics';
import { ChartCard } from './ChartCard';
import { ChartTable } from './ChartTable';
import { SENTIMENTS } from './chartTheme';
import { formatCount, formatShare } from './dateRange';
import { HorizontalBars } from './HorizontalBars';

interface SentimentChartProps {
  scope: AnalyticsScope;
  range: DateRange;
}

const countItems = (count: number): string => `${formatCount(count)} ${count === 1 ? 'item' : 'items'}`;

function UnfinishedSentiment({ scope, totals }: { scope: AnalyticsScope; totals: SentimentTotals }) {
  const { pending, failed } = totals;
  if (pending === 0 && failed === 0) return null;
  return (
    <Stack mt="auto" pt="4" gap="3" textStyle="sm">
      {pending > 0 && (
        <HStack gap="2" align="flex-start">
          <Icon as={Clock} boxSize="4" mt="0.5" color="fg.muted" aria-hidden />
          <Text>{countItems(pending)} waiting to be analyzed</Text>
        </HStack>
      )}
      {failed > 0 && (
        <Flex wrap="wrap" align="center" justify="space-between" gap="3">
          <HStack gap="2" align="flex-start" flex="1" minW="44">
            <Icon as={TriangleAlert} boxSize="4" mt="0.5" color="fg.error" aria-hidden />
            <Text>
              {countItems(failed)} could not be analyzed.{' '}
              {scope === 'all'
                ? 'Choose a project above to retry its items.'
                : 'Retrying covers the whole project, not only these dates.'}
            </Text>
          </HStack>
          {scope !== 'all' && <RetrySentimentButton projectId={scope} />}
        </Flex>
      )}
    </Stack>
  );
}

export function SentimentChart({ scope, range }: SentimentChartProps) {
  const query = useAnalyticsSummary(scope, range);
  return (
    <ChartCard title="Sentiment split" query={query}>
      {({ sentiment }) => {
        const { positive, neutral, negative, pending, failed } = sentiment;
        const total = positive + neutral + negative;
        if (total + pending + failed === 0) return 'There is nothing to analyze for these dates.';
        return {
          summary:
            total === 0
              ? 'Nothing has been analyzed for these dates yet.'
              : `${formatShare(positive, total)} positive, from ${formatCount(total)} analyzed ${total === 1 ? 'item' : 'items'}.`,
          chart: total > 0 && (
            <HorizontalBars
              label="Analyzed items by sentiment"
              items={SENTIMENTS.map(({ label, name, icon, token, color }) => ({
                id: label,
                name,
                value: sentiment[label],
                detail: `${formatShare(sentiment[label], total)} of analyzed items`,
                icon,
                token,
                color,
              }))}
            />
          ),
          table: (
            <ChartTable
              caption="Items by sentiment"
              headers={['Sentiment', 'Items', 'Share']}
              rows={[
                ...SENTIMENTS.map(({ label, name }) => ({
                  id: label,
                  name,
                  count: sentiment[label],
                  share: formatShare(sentiment[label], total),
                })),
                { id: 'pending', name: 'Waiting', count: pending, share: '–' },
                { id: 'failed', name: 'Not analyzed', count: failed, share: '–' },
              ].map(({ id, name, count, share }) => ({
                id,
                cells: [name, formatCount(count), share],
              }))}
            />
          ),
          footer: <UnfinishedSentiment scope={scope} totals={sentiment} />,
        };
      }}
    </ChartCard>
  );
}
