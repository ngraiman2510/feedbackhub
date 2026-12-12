import { QueryClient } from '@tanstack/react-query';
import axios from 'axios';

const MAX_RETRIES = 2;

/** Retrying cannot fix a 4xx response such as 404 or 422, so only other failures are retried. */
function shouldRetry(failureCount: number, error: unknown): boolean {
  const status = axios.isAxiosError(error) ? error.response?.status : undefined;
  if (status !== undefined && status < 500) return false;
  return failureCount < MAX_RETRIES;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: shouldRetry, staleTime: 30_000, refetchOnWindowFocus: false },
    },
  });
}
