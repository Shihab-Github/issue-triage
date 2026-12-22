import type { ReviewStatus } from '../../domain/issue';
import Kbd from '../ui/Kbd';

type ReviewActionsProps = {
  status: ReviewStatus;
  hasEdits: boolean;
  // True when the reply box is empty, so we can say what Approve will send.
  replyIsEmpty: boolean;
  // True for the instant between the click and the screen moving on.
  isSaving: boolean;
  // True while the AI is still writing the reply. Approving then would send half
  // a sentence, so the buttons wait.
  isDrafting: boolean;
  onApprove: () => void;
  onReject: () => void;
  onDiscardEdits: () => void;
};

const BUTTON_FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600';

function describeApproval(replyIsEmpty: boolean, isDrafting: boolean): string {
  if (isDrafting) {
    return 'The draft is still being written. Wait for it, or press Stop.';
  }
  if (replyIsEmpty) {
    return 'Approving sends no reply.';
  }
  return 'Approving posts the reply above.';
}

/*
 * The bar at the bottom of the pane. It is a sibling of the scrolling area (not
 * inside it), so it stays put while the issue scrolls above it and is always
 * visible, with no `position: sticky` tricks.
 */
export default function ReviewActions({
  status,
  hasEdits,
  replyIsEmpty,
  isSaving,
  isDrafting,
  onApprove,
  onReject,
  onDiscardEdits,
}: ReviewActionsProps) {
  const barClasses =
    'flex shrink-0 items-center gap-3 border-t border-slate-200 bg-white px-6 py-3';

  if (status !== 'pending') {
    return (
      <div className={barClasses}>
        <p className="text-sm text-slate-600">This issue was {status}. No further action needed.</p>
      </div>
    );
  }

  return (
    <div className={barClasses}>
      {/* `disabled={isSaving}` stops a double click from sending the decision twice. */}
      <button
        type="button"
        disabled={isSaving || isDrafting}
        onClick={onApprove}
        aria-keyshortcuts="A"
        className={`flex items-center gap-2 rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50 ${BUTTON_FOCUS}`}
      >
        Approve
        <Kbd decorative className="border-emerald-400 text-emerald-100">
          a
        </Kbd>
      </button>
      <button
        type="button"
        disabled={isSaving || isDrafting}
        onClick={onReject}
        aria-keyshortcuts="X"
        className={`flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 ${BUTTON_FOCUS}`}
      >
        Reject
        <Kbd decorative className="border-slate-300 bg-slate-50 text-slate-600">
          x
        </Kbd>
      </button>

      <p className="text-sm text-slate-500">{describeApproval(replyIsEmpty, isDrafting)}</p>

      <div className="flex-1" />

      {hasEdits && (
        <button
          type="button"
          onClick={onDiscardEdits}
          className={`rounded text-sm font-medium text-slate-700 underline hover:text-slate-900 ${BUTTON_FOCUS}`}
        >
          Discard my edits
        </button>
      )}
    </div>
  );
}
