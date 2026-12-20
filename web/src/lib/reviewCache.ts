import type { Issue, ReviewDecision } from '../domain/issue';

/*
 * Pure helpers for changing the list of issues in the cache.
 *
 * An OPTIMISTIC update means: show the result of an action immediately, BEFORE the
 * server has confirmed it, because it almost always will. The screen then feels
 * instant instead of waiting for the network. If the server says no, we roll back.
 */

// What the issue will look like once the server accepts the decision. This
// mirrors what the server does (see PUT /api/issues/{number}/review in
// docs/API.md): status and reply are replaced, and the label becomes the one the
// reviewer chose. Confidence and reason stay as the model reported them.
//
// It is a PREDICTION. The server's answer is the truth and replaces it as soon
// as it arrives.
export function applyDecision(issue: Issue, decision: ReviewDecision): Issue {
  return {
    ...issue,
    status: decision.status,
    reply: decision.reply,
    classification: { ...issue.classification, label: decision.label },
  };
}

// Returns a new list in which the issue with the same number is swapped for
// `replacement`. All other issues are untouched (the very same objects).
//
// Rolling back ONE issue, instead of restoring a snapshot of the whole list, is
// deliberate. Imagine approving #5 and then #6 quickly, and #5 fails. A snapshot
// taken before #5 would also undo #6, which succeeded. Replacing only #5 cannot.
export function replaceIssue(issues: readonly Issue[], replacement: Issue): Issue[] {
  return issues.map((issue) => (issue.number === replacement.number ? replacement : issue));
}

/*
 * After a decision, which issue should the reviewer see next?
 *
 * `visibleIssues` is the list as the reviewer sees it (after filters), in order.
 * We want the next issue that still NEEDS a decision: first looking further down
 * the list, then, if we were at the bottom, back up. null means "nothing left".
 */
export function pickNextIssueNumber(
  visibleIssues: readonly Issue[],
  currentNumber: number,
): number | null {
  const currentIndex = visibleIssues.findIndex((issue) => issue.number === currentNumber);

  for (let index = currentIndex + 1; index < visibleIssues.length; index += 1) {
    const candidate = visibleIssues[index];
    if (candidate !== undefined && candidate.status === 'pending') {
      return candidate.number;
    }
  }

  // If the current issue is not in the list (currentIndex is -1), this loop
  // starts above the first entry and finds nothing, which is fine.
  for (let index = currentIndex - 1; index >= 0; index -= 1) {
    const candidate = visibleIssues[index];
    if (candidate !== undefined && candidate.status === 'pending') {
      return candidate.number;
    }
  }

  return null;
}
