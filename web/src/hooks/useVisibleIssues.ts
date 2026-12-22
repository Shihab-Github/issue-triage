import { useMemo } from 'react';
import { useIssuesQuery } from '../api/queries';
import type { Issue } from '../domain/issue';
import { filterIssues } from '../lib/filterIssues';
import { useUiStore } from '../store/uiStore';

/*
 * The issues the reviewer can see in the queue right now: all issues, narrowed by
 * the current filters, in list order.
 *
 * Keyboard navigation and "which issue is next after a decision" both need this
 * exact list, so it lives in one place instead of being worked out twice.
 *
 * `useMemo` keeps the SAME array between renders until the issues or filters
 * change, so code that receives it does not see a "new" list on every render.
 */
export function useVisibleIssues(): readonly Issue[] {
  const { data: allIssues } = useIssuesQuery();
  const filters = useUiStore((state) => state.filters);

  return useMemo(() => filterIssues(allIssues ?? [], filters), [allIssues, filters]);
}
