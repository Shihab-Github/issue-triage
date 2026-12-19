import { useDeferredValue, useMemo, useState } from 'react';
import { describeError } from '../../api/describeError';
import { useIssuesQuery } from '../../api/queries';
import { countByStatus, filterIssues } from '../../lib/filterIssues';
import { useUiStore } from '../../store/uiStore';
import FilterBar from './FilterBar';
import IssueList from './IssueList';

function QueueSkeleton() {
  return (
    <div role="status" aria-label="Loading issues" className="flex-1 overflow-hidden">
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} className="h-24 animate-pulse border-b border-slate-200 px-4 py-4">
          <div className="h-4 w-3/4 rounded bg-slate-200" />
          <div className="mt-3 h-3 w-1/2 rounded bg-slate-100" />
        </div>
      ))}
    </div>
  );
}

function QueueError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="m-4 rounded border border-rose-200 bg-rose-50 p-4 text-sm">
      <p className="font-medium text-rose-800">The issues could not be loaded.</p>
      <p className="mt-1 text-rose-700">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 rounded border border-rose-300 bg-white px-3 py-1.5 text-rose-800 hover:bg-rose-100"
      >
        Try again
      </button>
    </div>
  );
}

/*
 * The left pane: filters on top, the list of issues below.
 *
 * It reads from two places that each own a different kind of state:
 *   - TanStack Query owns the issues (server state);
 *   - the Zustand store owns the filters and the selection (UI state).
 */
export default function IssueQueue() {
  const issuesQuery = useIssuesQuery();

  const filters = useUiStore((state) => state.filters);
  const selectedIssueNumber = useUiStore((state) => state.selectedIssueNumber);
  const selectIssue = useUiStore((state) => state.selectIssue);
  const clearFilters = useUiStore((state) => state.clearFilters);

  // While the user is typing, React treats the search text used for filtering
  // as low priority: the input stays responsive, and the list catches up right
  // after. Useful once lists get big.
  const deferredSearchText = useDeferredValue(filters.searchText);

  // "Now", captured once, so every row measures its age against the same moment.
  const [now] = useState(() => Date.now());

  const allIssues = issuesQuery.data;

  const visibleIssues = useMemo(() => {
    if (allIssues === undefined) {
      return [];
    }
    return filterIssues(allIssues, { ...filters, searchText: deferredSearchText });
  }, [allIssues, filters, deferredSearchText]);

  const statusCounts = useMemo(() => countByStatus(allIssues ?? []), [allIssues]);

  if (issuesQuery.isPending) {
    return <QueueSkeleton />;
  }

  if (issuesQuery.isError) {
    return (
      <QueueError
        message={describeError(issuesQuery.error)}
        onRetry={() => {
          void issuesQuery.refetch();
        }}
      />
    );
  }

  const scrollResetKey = [
    filters.status,
    filters.label,
    filters.lowConfidenceOnly,
    deferredSearchText,
  ].join('|');

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <FilterBar
        statusCounts={statusCounts}
        visibleCount={visibleIssues.length}
        totalCount={issuesQuery.data.length}
      />

      {visibleIssues.length === 0 ? (
        <div className="p-6 text-center text-sm text-slate-500">
          <p>No issues match these filters.</p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-2 font-medium text-sky-700 underline hover:text-sky-900"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <IssueList
          issues={visibleIssues}
          selectedIssueNumber={selectedIssueNumber}
          now={now}
          onSelect={selectIssue}
          scrollResetKey={scrollResetKey}
        />
      )}
    </div>
  );
}
