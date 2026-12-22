import { useReviewMutation } from '../api/reviewMutation';
import type { Issue, Label, ReviewDecision } from '../domain/issue';
import { focusQueue } from '../lib/focusTargets';
import { pickNextIssueNumber } from '../lib/reviewCache';
import { useAnnouncerStore } from '../store/announcerStore';
import { useUiStore } from '../store/uiStore';
import { useVisibleIssues } from './useVisibleIssues';

/*
 * "Approve" and "Reject" as two simple functions.
 *
 * Both do the same four things:
 *   1. build the decision from what the reviewer chose,
 *   2. send it (the screen updates optimistically, see api/reviewMutation.ts),
 *   3. move the reviewer to the next issue that needs a decision,
 *   4. keep the keyboard focus and screen reader informed (see below).
 *
 * Step 3 is what makes reviewing fast: decide, decide, decide, with no clicking
 * back into the list. It is also why failures need their own banner, since the
 * reviewer is already looking at another issue when one arrives.
 */
export function useReviewActions() {
  const review = useReviewMutation();
  const visibleIssues = useVisibleIssues();
  const selectIssue = useUiStore((state) => state.selectIssue);
  const announce = useAnnouncerStore((state) => state.announce);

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
    const nextIssueNumber = pickNextIssueNumber(visibleIssues, issue.number);

    review.mutate({ issueNumber: issue.number, decision: { status, label, reply } });

    // If nothing is left to review, stay put: the pane then shows this issue as
    // approved or rejected, which confirms what just happened.
    if (nextIssueNumber !== null) {
      selectIssue(nextIssueNumber);
    }

    // Step 4. The button that was just pressed is about to be replaced by the next
    // issue's view. A focused element that disappears leaves the focus on the page
    // itself, and keyboard and screen reader users are thrown back to the top. So
    // we hand the focus to the queue ourselves: the screen reader then reads out
    // the next issue, and the next keystroke works at once.
    focusQueue();

    // Sighted users see the issue leave the queue. Say it for everyone else.
    const verb = status === 'approved' ? 'Approved' : 'Rejected';
    announce(
      nextIssueNumber === null
        ? `${verb} #${issue.number}. Nothing left to review.`
        : `${verb} #${issue.number}.`,
    );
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
