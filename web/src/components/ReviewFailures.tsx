import { useReviewMutation } from '../api/reviewMutation';
import { useReviewFailureStore, type ReviewFailure } from '../store/reviewFailureStore';
import { useUiStore } from '../store/uiStore';

/*
 * A banner for decisions the server did not accept.
 *
 * It sits above the panes, outside the detail view, because by the time a failure
 * arrives the reviewer has usually moved on to another issue. It stays until the
 * reviewer deals with it: that is the price of optimistic updates. We told the
 * reviewer "done" before it was, so we must not let a failure go unnoticed.
 */
export default function ReviewFailures() {
  const failures = useReviewFailureStore((state) => state.failures);
  const dismissFailure = useReviewFailureStore((state) => state.dismissFailure);
  const selectIssue = useUiStore((state) => state.selectIssue);
  const review = useReviewMutation();

  if (failures.length === 0) {
    return null;
  }

  function retry(failure: ReviewFailure): void {
    // Remove the old message first; the new attempt either succeeds (nothing to
    // show) or fails again (a fresh message appears).
    dismissFailure(failure.id);
    review.mutate({ issueNumber: failure.issueNumber, decision: failure.decision });
  }

  const buttonClasses =
    'rounded text-sm font-medium underline hover:text-danger-fg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger';

  return (
    <div className="flex flex-col gap-1 border-b border-danger-line bg-danger-bg px-6 py-2">
      {failures.map((failure) => (
        // role="alert" makes a screen reader announce each message the moment
        // it appears.
        <div
          key={failure.id}
          role="alert"
          className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-danger-fg"
        >
          <p>
            Could not save your decision on #{failure.issueNumber} ({failure.decision.status}):{' '}
            {failure.message} The issue is back in the queue.
          </p>
          <button
            type="button"
            className={buttonClasses}
            onClick={() => {
              retry(failure);
            }}
          >
            Try again
          </button>
          <button
            type="button"
            className={buttonClasses}
            onClick={() => {
              selectIssue(failure.issueNumber);
            }}
          >
            Open #{failure.issueNumber}
          </button>
          <button
            type="button"
            className={buttonClasses}
            onClick={() => {
              dismissFailure(failure.id);
            }}
          >
            Dismiss
          </button>
        </div>
      ))}
    </div>
  );
}
