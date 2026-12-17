import { Box, Flex, Icon, Stack, Text } from '@chakra-ui/react';
import { useAnalyticsTrends } from '@/hooks/useAnalytics';
import type { AnalyticsScope, DateRange } from '@/types/analytics';
import { ChartCard } from './ChartCard';
import { ChartTable } from './ChartTable';
import { SENTIMENTS } from './chartTheme';
import { DailyAreaChart } from './DailyAreaChart';
import { formatCount, formatDate } from './dateRange';
import { groupPoints, type ChartPoint } from './trendPoints';

interface SentimentTrendChartProps {
  scope: AnalyticsScope;
  range: DateRange;
}

const getTooltipRows = (point: ChartPoint) =>
  SENTIMENTS.map(({ label, name, token }) => ({
    name: name.toLowerCase(),
    value: formatCount(point[label]),
    token,
  }));

/**
 * One small chart for each sentiment, all on the same scale. Each is named in words, so nobody has
 * to tell three overlapping colors apart.
 */
export function SentimentTrendChart({ scope, range }: SentimentTrendChartProps) {
  const query = useAnalyticsTrends(scope, range);
  return (
    <ChartCard title="Sentiment over time" query={query}>
      {({ points }) => {
        const { chartPoints, unit } = groupPoints(points);
        const max = Math.max(...chartPoints.flatMap((point) => SENTIMENTS.map(({ label }) => point[label])));
        if (max <= 0) return 'No sentiment has been analyzed for these dates yet.';
        return {
          summary: `Analyzed feedback, reviews, and survey responses each ${unit}.`,
          chart: (
            <Stack gap="3">
              {SENTIMENTS.map(({ label, name, icon, token, color }, index) => {
                const isLast = index === SENTIMENTS.length - 1;
                const total = points.reduce((sum, point) => sum + point[label], 0);
                return (
                  <Box key={label}>
                    <Flex align="center" gap="2" textStyle="sm">
                      <Icon as={icon} boxSize="4" color={token} aria-hidden />
                      <Text fontWeight="medium">{name}</Text>
                      <Text color="fg.muted">{formatCount(total)}</Text>
                    </Flex>
                    <DailyAreaChart
                      label={`${name} items each ${unit}`}
                      points={chartPoints}
                      dataKey={label}
                      color={color}
                      max={max}
                      height={isLast ? 100 : 70}
                      showDates={isLast}
                      getTooltipRows={getTooltipRows}
                    />
                  </Box>
                );
              })}
            </Stack>
          ),
          table: (
            <ChartTable
              caption="Analyzed items each day, by sentiment"
              headers={['Date (UTC)', ...SENTIMENTS.map(({ name }) => name)]}
              rows={points.map((point) => ({
                id: point.date,
                cells: [
                  formatDate(point.date),
                  ...SENTIMENTS.map(({ label }) => formatCount(point[label])),
                ],
              }))}
            />
          ),
        };
      }}
    </ChartCard>
  );
}
