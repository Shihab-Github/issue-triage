import { useVirtualizer } from '@tanstack/react-virtual';
import { useEffect, useEffectEvent, useRef, type KeyboardEvent } from 'react';
import type { Issue } from '../../domain/issue';
import { optionDomId, QUEUE_LISTBOX_ID } from '../../lib/focusTargets';
import { pickIssueNumberForListboxKey, toListboxKey } from '../../lib/queueNavigation';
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
 * The queue: a virtualized, single-select LISTBOX.
 *
 * A listbox is the standard widget for "pick one item from a list". It works like
 * this for the keyboard and for screen readers:
 *   - the whole list is ONE Tab stop (it has tabindex="0"; the rows have none),
 *     so Tab no longer walks through every visible row;
 *   - arrow keys, Home, End, PageUp and PageDown move through the rows;
 *   - the focus stays on the listbox itself. It names the active row with
 *     `aria-activedescendant`, and the screen reader reads that row aloud.
 *
 * Here "selected" and "active" are the same thing: moving to a row opens that
 * issue (selection follows focus), like an email client's message list.
 *
 * Rendering 250 rows is fine, but 25,000 would make the page crawl. Virtualization
 * draws only the rows currently visible (plus a few extra above and below) and
 * positions them as if the full list existed. The scrollbar stays accurate
 * because the inner box is as tall as the full list would be.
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

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    // Leave Ctrl, Cmd, Alt and Shift combinations to the browser.
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
      return;
    }

    const key = toListboxKey(event.key);
    if (key === null) {
      return;
    }

    // These keys would also scroll the list by themselves. We move the selection
    // and scroll to it ourselves (above), so the default must not run as well.
    event.preventDefault();

    // PageDown moves about one screen, minus one row so the reader keeps context.
    const visibleRowCount = Math.floor(event.currentTarget.clientHeight / ROW_HEIGHT_PX);
    const pageSize = Math.max(1, visibleRowCount - 1);

    const target = pickIssueNumberForListboxKey(issues, selectedIssueNumber, key, pageSize);
    if (target !== null) {
      onSelect(target);
    }
  }

  const virtualRows = virtualizer.getVirtualItems();

  // aria-activedescendant must point at an element that exists. A row far outside
  // the part that is drawn does not, so it is only set when the row is on screen.
  const selectedIndex = issues.findIndex((issue) => issue.number === selectedIssueNumber);
  const isSelectedRowRendered = virtualRows.some((row) => row.index === selectedIndex);
  const activeDescendantId =
    selectedIssueNumber !== null && isSelectedRowRendered
      ? optionDomId(selectedIssueNumber)
      : undefined;

  return (
    <div
      ref={scrollElementRef}
      id={QUEUE_LISTBOX_ID}
      role="listbox"
      aria-label="Issues"
      aria-activedescendant={activeDescendantId}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="min-h-0 flex-1 overflow-y-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
    >
      <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
        {virtualRows.map((virtualRow) => {
          const issue = issues[virtualRow.index];
          if (issue === undefined) {
            return null;
          }

          // This wrapper only positions the row. It has no role of its own, so
          // the option inside it counts as a direct part of the listbox.
          return (
            <div
              key={issue.number}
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
                position={virtualRow.index + 1}
                listSize={issues.length}
                onSelect={onSelect}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
