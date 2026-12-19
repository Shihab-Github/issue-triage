import type { ReviewStatus } from '../../domain/issue';

type ReviewActionsProps = {
  status: ReviewStatus;
  hasEdits: boolean;
  onDiscardEdits: () => void;
};

/*
 * The bar at the bottom of the pane. It is a sibling of the scrolling area (not
 * inside it), so it stays put while the issue scrolls above it and is always
 * visible, with no `position: sticky` tricks.
 *
 * The Approve and Reject buttons are deliberately disabled for now: sending a
 * decision to the server, and updating the screen while it travels, is the whole
 * subject of Milestone 7. Everything the reviewer decides is already prepared.
 */
export default function ReviewActions({ status, hasEdits, onDiscardEdits }: ReviewActionsProps) {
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
      <button
        type="button"
        disabled
        className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
      >
        Approve
      </button>
      <button
        type="button"
        disabled
        className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        Reject
      </button>

      <p className="text-sm text-slate-500">Sending decisions arrives in Milestone 7.</p>

      <div className="flex-1" />

      {hasEdits && (
        <button
          type="button"
          onClick={onDiscardEdits}
          className="rounded text-sm font-medium text-slate-700 underline hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
        >
          Discard my edits
        </button>
      )}
    </div>
  );
}
