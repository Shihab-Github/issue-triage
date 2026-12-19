import { useQuery } from '@tanstack/react-query';
import { fetchIssues } from './client';

// The cache key. Anything that fetches or updates the list of issues uses this
// same key, which is how TanStack Query knows they are the same data.
export const issuesQueryKey = ['issues'] as const;

export function useIssuesQuery() {
  return useQuery({
    queryKey: issuesQueryKey,
    // TanStack Query hands us an AbortSignal and cancels the request itself if
    // nobody needs the result any more.
    queryFn: ({ signal }) => fetchIssues(signal),
  });
}
