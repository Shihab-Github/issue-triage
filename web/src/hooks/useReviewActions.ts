import { useIssuesQuery } from '../api/queries';
import { useReviewMutation } from '../api/reviewMutation';
import type { Issue, Label, ReviewDecision } from '../domain/issue';
import { filterIssues } from '../lib/filterIssues';
import { pickNextIssueNumber } from '../lib/reviewCache';
import { useUiStore } from '../store/uiStore';

/*
 * "Approve" and "Reject" as two simple functions.
 *
 * Both do the same three things:
 *   1. build the decision from what the reviewer chose,
 *   2. send it (the screen updates optimistically, see api/reviewMutation.ts),
 *   3. move the reviewer to the next issue that needs a decision.
 *
 * Step 3 is what makes reviewing fast: decide, decide, decide, with no clicking
 * back into the list. It is also why failures need their own banner, since the
 * reviewer is already looking at another issue when one arrives.
 */
export function useReviewActions() {
  const review = useReviewMutation();
  const { data: allIssues } = useIssuesQuery();
  const filters = useUiStore((state) => state.filters);
  const selectIssue = useUiStore((state) => state.selectIssue);

  function decide(
    issue: Issue,
    status: ReviewDecision['status'],
    label: Label,
    replyText: string,
  ): void {
    // A rejected issue gets no reply. An approved one gets the reply text, or no
    // reply (null) if the box is empty, which the contract allows.
    let reply: string | null = null;
    if (status === 'approved' && replyText.trim() !== '') {
      reply = replyText;
    }

    // Work out the next issue BEFORE sending, while the list still shows this
    // issue as pending. Afterwards the optimistic update changes the list.
    const visibleIssues = filterIssues(allIssues ?? [], filters);
    const nextIssueNumber = pickNextIssueNumber(visibleIssues, issue.number);

    review.mutate({ issueNumber: issue.number, decision: { status, label, reply } });

    // If nothing is left to review, stay put: the pane then shows this issue as
    // approved or rejected, which confirms what just happened.
    if (nextIssueNumber !== null) {
      selectIssue(nextIssueNumber);
    }
  }

  return {
    approve: (issue: Issue, label: Label, replyText: string) => {
      decide(issue, 'approved', label, replyText);
    },
    reject: (issue: Issue, label: Label, replyText: string) => {
      decide(issue, 'rejected', label, replyText);
    },
    isSaving: review.isPending,
  };
}
