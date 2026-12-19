import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './errors';

/*
 * The single QueryClient: it holds the cache of everything we fetched.
 */

// Retrying makes sense for problems that may pass by themselves: no network, or
// a server error. It makes no sense for a 404 or for data that breaks the
// contract, because asking again returns the same answer.
function shouldRetry(failureCount: number, error: Error): boolean {
  if (failureCount >= 2) {
    return false;
  }
  return error instanceof ApiError && (error.status === 0 || error.status >= 500);
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // For 30 seconds after a fetch the data counts as fresh, so components
      // that ask for it again get the cached copy and no new request is sent.
      staleTime: 30_000,
      retry: shouldRetry,
    },
  },
});
