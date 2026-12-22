import type { Issue } from '../domain/issue';

export type Direction = 'next' | 'previous';

/*
 * Moving the selection through the queue, as pure functions.
 *
 * `visibleIssues` is the queue as the reviewer sees it (after filters), in order.
 * Unlike pickNextIssueNumber (used after a decision, which skips decided issues),
 * these move through rows of ANY status. A reviewer reading back through approved
 * issues expects the keys to step through all of them.
 *
 * Shared rules:
 *   - an empty list: null (nowhere to go);
 *   - nothing open yet, or the open issue is not in the list (a filter hides it):
 *     moving by offset starts at the first row;
 *   - at either end the selection stays where it is, with no wrap-around.
 *     Wrapping would jump from the last row to the first without any sign that
 *     you passed the end.
 */

// Move `offset` rows from the open issue (negative moves up), stopping at the ends.
export function pickIssueNumberByOffset(
  visibleIssues: readonly Issue[],
  currentNumber: number | null,
  offset: number,
): number | null {
  const firstIssue = visibleIssues[0];
  if (firstIssue === undefined) {
    return null;
  }

  if (currentNumber === null) {
    return firstIssue.number;
  }

  const currentIndex = visibleIssues.findIndex((issue) => issue.number === currentNumber);
  if (currentIndex === -1) {
    return firstIssue.number;
  }

  // Clamp: never before the first row, never after the last one.
  const lastIndex = visibleIssues.length - 1;
  const targetIndex = Math.min(Math.max(currentIndex + offset, 0), lastIndex);

  const target = visibleIssues[targetIndex];
  return target === undefined ? currentNumber : target.number;
}

// One row down or up (the "j" and "k" shortcuts).
export function pickNeighbourIssueNumber(
  visibleIssues: readonly Issue[],
  currentNumber: number | null,
  direction: Direction,
): number | null {
  return pickIssueNumberByOffset(visibleIssues, currentNumber, direction === 'next' ? 1 : -1);
}

// The first or the last row (the Home and End keys).
export function pickEdgeIssueNumber(
  visibleIssues: readonly Issue[],
  edge: 'first' | 'last',
): number | null {
  const issue = edge === 'first' ? visibleIssues[0] : visibleIssues[visibleIssues.length - 1];
  return issue === undefined ? null : issue.number;
}

// The keys a listbox understands, as the ARIA Authoring Practices describe them.
const LISTBOX_KEYS = ['ArrowDown', 'ArrowUp', 'Home', 'End', 'PageDown', 'PageUp'] as const;
export type ListboxKey = (typeof LISTBOX_KEYS)[number];

// A string from the keyboard event becomes a ListboxKey, or null if the key is not one.
// Looking it up in the list avoids a type cast.
export function toListboxKey(key: string): ListboxKey | null {
  return LISTBOX_KEYS.find((candidate) => candidate === key) ?? null;
}

/*
 * Which issue does this key select? `pageSize` is how many rows fit on screen,
 * so PageDown moves "one screen" down.
 *
 * Home and End do not depend on the open issue, so they also work when nothing is
 * open yet: End goes to the LAST row, not the first.
 */
export function pickIssueNumberForListboxKey(
  visibleIssues: readonly Issue[],
  currentNumber: number | null,
  key: ListboxKey,
  pageSize: number,
): number | null {
  switch (key) {
    case 'ArrowDown':
      return pickIssueNumberByOffset(visibleIssues, currentNumber, 1);
    case 'ArrowUp':
      return pickIssueNumberByOffset(visibleIssues, currentNumber, -1);
    case 'PageDown':
      return pickIssueNumberByOffset(visibleIssues, currentNumber, pageSize);
    case 'PageUp':
      return pickIssueNumberByOffset(visibleIssues, currentNumber, -pageSize);
    case 'Home':
      return pickEdgeIssueNumber(visibleIssues, 'first');
    case 'End':
      return pickEdgeIssueNumber(visibleIssues, 'last');
  }
}
