import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toaster } from '@/lib/toaster';
import { getErrorMessage } from '@/services/api';
import { retryFailedSentiment } from '@/services/sentimentService';
import type { SentimentQuery } from '@/types/sentiment';

const POLL_INTERVAL_MS = 5_000;
const POLL_LIMIT_MS = 60_000;

interface PollWindow {
  startedAt: number;
  pendingIds: Set<number>;
}

// Kept per query, so each page and filter gets its own minute. Entries go away with their query.
const pollWindows = new WeakMap<SentimentQuery, PollWindow>();

function getPendingIds({ state: { data } }: SentimentQuery): Set<number> {
  if (!data) return new Set();
  const items = 'items' in data ? data.items : [data];
  return new Set(
    items.filter((item) => item.sentiment?.status === 'pending').map((item) => item.id),
  );
}

/**
 * Refetches every 5 seconds while an item is waiting for its sentiment, for at most one minute.
 * The minute starts again when another item becomes pending, for example after a retry.
 *
 * Pass it straight to a query that returns a page of items or a single item:
 * `useQuery({ queryKey, queryFn, refetchInterval: pendingSentimentInterval })`
 */
export function pendingSentimentInterval(query: SentimentQuery): number | false {
  const pendingIds = getPendingIds(query);
  if (pendingIds.size === 0) {
    pollWindows.delete(query);
    return false;
  }
  const previous = pollWindows.get(query);
  const hasNewItem = [...pendingIds].some((id) => !previous?.pendingIds.has(id));
  const startedAt = previous && !hasNewItem ? previous.startedAt : Date.now();
  pollWindows.set(query, { startedAt, pendingIds });

  const nextPollAt = Date.now() - startedAt + POLL_INTERVAL_MS;
  return nextPollAt <= POLL_LIMIT_MS ? POLL_INTERVAL_MS : false;
}

/**
 * Analyzes a project's failed items again. The messages are sent from here, not from the button,
 * so they still appear if the person leaves the page before the request finishes.
 */
export function useRetrySentiment(projectId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => retryFailedSentiment(projectId),
    onSuccess: ({ queued }) => {
      // Feedback, reviews, responses, and analytics all show sentiment, and each module picks its
      // own query keys. Marking everything stale avoids a list of keys that could go out of date.
      // It stays cheap because only queries on screen refetch now; the rest wait until needed.
      void queryClient.invalidateQueries();
      if (queued === 0) {
        toaster.info({
          title: 'Nothing to retry',
          description: 'This project has no failed sentiment checks.',
        });
        return;
      }
      toaster.success({
        title: queued === 1 ? '1 item queued' : `${queued} items queued`,
        description: 'AI is checking the sentiment again. This usually takes a moment.',
      });
    },
    onError: (error) => {
      toaster.error({
        title: "Couldn't retry the sentiment checks",
        description: getErrorMessage(error),
      });
    },
  });
}
