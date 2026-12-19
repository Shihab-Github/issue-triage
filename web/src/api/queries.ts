import { queryOptions, useQuery } from '@tanstack/react-query';
import { fetchIssues } from './client';

// The cache key. Anything that fetches or updates the list of issues uses this
// same key, which is how TanStack Query knows they are the same data.
export const issuesQueryKey = ['issues'] as const;

/*
 * `queryOptions` bundles the key and the fetch function into one reusable
 * object. Several hooks can now share it, and TypeScript still knows the exact
 * type of the data. Without it, each hook would repeat the key and the function,
 * and a typo in one copy would quietly create a second, separate cache entry.
 */
export const issuesQueryOptions = queryOptions({
  queryKey: issuesQueryKey,
  // TanStack Query hands us an AbortSignal and cancels the request itself if
  // nobody needs the result any more.
  queryFn: ({ signal }) => fetchIssues(signal),
});

export function useIssuesQuery() {
  return useQuery(issuesQueryOptions);
}

/*
 * One issue, picked out of the cached list.
 *
 * There is no "fetch one issue" endpoint, and we do not need one: the list is
 * already in the cache. `select` runs on the cached data and returns just the
 * part this component cares about. The component then re-renders only when THAT
 * part changes, not whenever any other issue in the list does.
 *
 * `data` is undefined both while loading and when the number is not in the list.
 * Callers tell the two apart with `isSuccess`.
 */
export function useIssueQuery(issueNumber: number | null) {
  return useQuery({
    ...issuesQueryOptions,
    select: (issues) => issues.find((issue) => issue.number === issueNumber),
  });
}
