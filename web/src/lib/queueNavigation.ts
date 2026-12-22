import type { Issue } from '../domain/issue';

export type Direction = 'next' | 'previous';

/*
 * Which issue should "j" or "k" open?
 *
 * `visibleIssues` is the queue as the reviewer sees it (after filters), in order.
 * Unlike pickNextIssueNumber (used after a decision, which skips decided issues),
 * this moves exactly one row, whatever the status. A reviewer reading back
 * through approved issues expects "k" to step through all of them.
 *
 * Rules:
 *   - nothing open yet, or the open issue is not in the list (a filter hides it):
 *     start at the first row;
 *   - at either end: stay where you are, no wrap-around. Wrapping would jump from
 *     the last row to the first without any sign that you passed the end;
 *   - an empty list: null (nowhere to go).
 */
export function pickNeighbourIssueNumber(
  visibleIssues: readonly Issue[],
  currentNumber: number | null,
  direction: Direction,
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

  const targetIndex = direction === 'next' ? currentIndex + 1 : currentIndex - 1;

  // Past either end the lookup returns undefined (an index of -1 or of
  // `length` is outside the list), which is our "no neighbour" signal.
  const target = visibleIssues[targetIndex];
  if (target === undefined) {
    return currentNumber;
  }
  return target.number;
}
