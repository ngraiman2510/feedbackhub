import { Box, Button, Flex, Heading, Skeleton, Text, VisuallyHidden } from '@chakra-ui/react';
import type { UseQueryResult } from '@tanstack/react-query';
import { ChartColumn, Table2 } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { ErrorState } from '@/components/ui/ErrorState';
import { GlassCard } from '@/components/ui/GlassCard';

export interface ChartView {
  /** The main point in a sentence, so nobody has to read it off the chart. */
  summary: string;
  chart: ReactNode;
  /** The same numbers as a ChartTable. */
  table: ReactNode;
  footer?: ReactNode;
}

export interface ChartCardProps<T> {
  title: string;
  query: UseQueryResult<T>;
  /** Return a string instead of a view when there is nothing to draw. */
  children: (data: T) => ChartView | string;
}

/** Frames one chart with its own loading, error, and empty states, and a table of its numbers. */
export function ChartCard<T>({ title, query, children }: ChartCardProps<T>) {
  const titleId = useId();
  const [showsTable, setShowsTable] = useState(false);
  const { data, error, isPlaceholderData, isFetching, refetch } = query;

  const frame = (content: ReactNode, action?: ReactNode) => (
    <GlassCard
      as="section"
      aria-labelledby={titleId}
      interactive={false}
      h="full"
      p={{ base: '4', md: '6' }}
      display="flex"
      flexDirection="column"
    >
      <Flex align="center" justify="space-between" gap="3" minH="9" mb="1">
        <Heading as="h2" id={titleId} size="lg">
          {title}
        </Heading>
        {action}
      </Flex>
      {content}
    </GlassCard>
  );

  if (data === undefined) {
    return frame(
      error ? (
        <ErrorState error={error} onRetry={() => void refetch()} isRetrying={isFetching} />
      ) : (
        <Box role="status">
          <VisuallyHidden>Loading {title.toLowerCase()}</VisuallyHidden>
          <Skeleton h="5" w="60%" mb="4" />
          <Skeleton h="52" borderRadius="lg" />
        </Box>
      ),
    );
  }

  const view = children(data);
  if (typeof view === 'string') {
    return frame(
      <Text color="fg.muted" my="auto" py="8" textAlign="center">
        {view}
      </Text>,
    );
  }

  const toggleLabel = showsTable ? 'Show chart' : 'Show table';
  return frame(
    <Box
      flex="1"
      display="flex"
      flexDirection="column"
      aria-busy={isPlaceholderData}
      opacity={isPlaceholderData ? 0.5 : 1}
      transition="opacity 0.2s"
    >
      <Text color="fg.muted" textStyle="sm" mb="4">
        {view.summary}
      </Text>
      {showsTable ? view.table : view.chart}
      {view.footer}
    </Box>,
    <Button
      variant="ghost"
      size="sm"
      color="fg.muted"
      flexShrink="0"
      mr="-2"
      aria-label={`${toggleLabel}: ${title}`}
      onClick={() => setShowsTable(!showsTable)}
    >
      {showsTable ? <ChartColumn aria-hidden /> : <Table2 aria-hidden />}
      {toggleLabel}
    </Button>,
  );
}
