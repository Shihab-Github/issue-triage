import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { describeError } from '../../api/describeError';
import { useIssuesQuery } from '../../api/queries';
import { countByStatus, filterIssues } from '../../lib/filterIssues';
import { QUEUE_EMPTY_ID } from '../../lib/focusTargets';
import { useUiStore } from '../../store/uiStore';
import FilterBar from './FilterBar';
import IssueList from './IssueList';

function QueueSkeleton() {
  return (
    <div role="status" aria-label="Loading issues" className="flex-1 overflow-hidden">
      {Array.from({ length: 8 }, (_, index) => (
        <div
          key={index}
          className="h-24 animate-pulse border-b border-line px-4 py-4 motion-reduce:animate-none"
        >
          <div className="h-4 w-3/4 rounded bg-sunken-strong" />
          <div className="mt-3 h-3 w-1/2 rounded bg-sunken" />
        </div>
      ))}
    </div>
  );
}

function QueueError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="m-4 rounded border border-danger-line bg-danger-bg p-4 text-sm">
      <p className="font-medium text-danger-fg">The issues could not be loaded.</p>
      <p className="mt-1 text-danger-fg">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 rounded border border-danger-line bg-surface px-3 py-1.5 text-danger-fg hover:bg-danger-soft"
      >
        Try again
      </button>
    </div>
  );
}

/*
 * What the list shows when no issue matches the filters.
 *
 * It also rescues the keyboard focus. If the reviewer just decided the last
 * matching issue, the list (which had the focus) disappears, and the browser
 * drops the focus on the page itself. On mount we check for that and take the
 * focus, so the user is not thrown back to the top of the page. A focus that is
 * somewhere else on purpose (for example in the search box) is left alone.
 */
function EmptyQueue({ onClear }: { onClear: () => void }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const active = document.activeElement;
    if (active === null || active === document.body) {
      containerRef.current?.focus({ preventScroll: true });
    }
  }, []);

  return (
    <div
      ref={containerRef}
      id={QUEUE_EMPTY_ID}
      // -1 means "can receive focus from a script, but is not a Tab stop".
      tabIndex={-1}
      className="p-6 text-center text-sm text-fg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
    >
      <p>No issues match these filters.</p>
      <button
        type="button"
        onClick={onClear}
        className="mt-2 font-medium text-link underline hover:text-link-hover"
      >
        Clear filters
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
        <EmptyQueue onClear={clearFilters} />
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
