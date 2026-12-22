import { useVirtualizer } from '@tanstack/react-virtual';
import { useEffect, useEffectEvent, useRef } from 'react';
import type { Issue } from '../../domain/issue';
import IssueRow from './IssueRow';

// Every row has the same height. That lets the virtualizer compute the position
// of any row with simple arithmetic instead of measuring each one.
const ROW_HEIGHT_PX = 96;

type IssueListProps = {
  issues: readonly Issue[];
  selectedIssueNumber: number | null;
  now: number;
  onSelect: (issueNumber: number) => void;
  // When this value changes (because a filter changed), the list jumps back to
  // the top so the user does not end up scrolled past the new, shorter results.
  scrollResetKey: string;
};

/*
 * A virtualized list.
 *
 * Rendering 250 rows is fine, but rendering 25,000 would make the page crawl.
 * Virtualization draws only the rows currently visible (plus a few extra above
 * and below) and positions them as if the full list existed. The scrollbar
 * stays accurate because the container is as tall as the full list would be.
 */
export default function IssueList({
  issues,
  selectedIssueNumber,
  now,
  onSelect,
  scrollResetKey,
}: IssueListProps) {
  const scrollElementRef = useRef<HTMLDivElement>(null);

  // This lint rule only matters if the experimental React Compiler is used to
  // auto-memoize components. This project does not use it, so the warning does
  // not apply here.
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useVirtualizer({
    count: issues.length,
    getScrollElement: () => scrollElementRef.current,
    estimateSize: () => ROW_HEIGHT_PX,
    overscan: 8,
  });

  useEffect(() => {
    scrollElementRef.current?.scrollTo({ top: 0 });
  }, [scrollResetKey]);

  // Keep the selected row on screen. Pressing "j" fifty times would otherwise
  // select rows far below the visible part of the list, and the reviewer would
  // be looking at an issue with no sign of where it sits in the queue.
  //
  // Only a CHANGE OF SELECTION triggers this (see the dependency list). If it
  // also ran whenever the list changed, a background refresh would drag the
  // view back to the selected row while the reviewer was scrolling elsewhere.
  // `useEffectEvent` lets the effect read the current list without depending
  // on it.
  const scrollToSelected = useEffectEvent(() => {
    const selectedIndex = issues.findIndex((issue) => issue.number === selectedIssueNumber);
    if (selectedIndex !== -1) {
      // "auto" scrolls only if the row is not already fully visible, and then
      // by the smallest amount that brings it into view.
      virtualizer.scrollToIndex(selectedIndex, { align: 'auto' });
    }
  });

  useEffect(() => {
    scrollToSelected();
  }, [selectedIssueNumber]);

  return (
    <div ref={scrollElementRef} className="min-h-0 flex-1 overflow-y-auto">
      <ul
        aria-label="Issues"
        className="relative w-full"
        style={{ height: virtualizer.getTotalSize() }}
      >
        {virtualizer.getVirtualItems().map((virtualRow) => {
          const issue = issues[virtualRow.index];
          if (issue === undefined) {
            return null;
          }

          return (
            // aria-posinset and aria-setsize tell screen readers "item 57 of
            // 196", even though most items are not in the page at that moment.
            <li
              key={issue.number}
              aria-posinset={virtualRow.index + 1}
              aria-setsize={issues.length}
              className="absolute top-0 left-0 w-full"
              style={{
                height: virtualRow.size,
                transform: `translateY(${virtualRow.start}px)`,
              }}
            >
              <IssueRow
                issue={issue}
                isSelected={issue.number === selectedIssueNumber}
                now={now}
                onSelect={onSelect}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
