import { useIssueQuery } from '../../api/queries';
import type { Issue } from '../../domain/issue';
import { useDraftReply } from '../../hooks/useDraftReply';
import { useReviewActions } from '../../hooks/useReviewActions';
import { useShortcuts } from '../../hooks/useShortcuts';
import {
  getEffectiveLabel,
  getEffectiveReply,
  hasEdits,
  isLabelEdited,
  isReplyEdited,
} from '../../lib/reviewEdits';
import { useEditsStore } from '../../store/editsStore';
import { useUiStore } from '../../store/uiStore';
import ClassificationSection from './ClassificationSection';
import DuplicatesSection from './DuplicatesSection';
import IssueHeader from './IssueHeader';
import ReplyEditor from './ReplyEditor';
import ReviewActions from './ReviewActions';

// A box that fills the pane and scrolls by itself. The issue view below uses the
// same idea: its scrolling element lives inside the component that gets a new
// `key` per issue, so the scroll position starts at the top again.
const SCROLL_AREA = 'h-full overflow-y-auto p-6';

/*
 * The right-hand pane. It decides WHICH of four things to show: nothing
 * selected, still loading, selected issue missing, or the issue itself.
 */
export default function IssueDetail() {
  const selectedIssueNumber = useUiStore((state) => state.selectedIssueNumber);
  const { data: issue, isSuccess } = useIssueQuery(selectedIssueNumber);

  if (selectedIssueNumber === null) {
    return (
      <div className={SCROLL_AREA}>
        <p className="text-sm text-slate-500">Select an issue from the queue to review it.</p>
      </div>
    );
  }

  if (issue === undefined) {
    return (
      <div className={SCROLL_AREA}>
        <p role="status" className="text-sm text-slate-500">
          {isSuccess ? `Issue #${selectedIssueNumber} was not found.` : 'Loading issue…'}
        </p>
      </div>
    );
  }

  // `key` tells React "this is a different thing, not an update of the old one".
  // A new key throws the old subtree away and builds a fresh one, so nothing from
  // the previous issue (scroll position, focus) can leak into this one.
  return <IssueDetailContent key={issue.number} issue={issue} />;
}

function IssueDetailContent({ issue }: { issue: Issue }) {
  // Subscribe to this issue's edits only. Editing issue #101 does not re-render
  // a pane showing #102, because its slice of the store did not change.
  const edits = useEditsStore((state) => state.editsByIssue[issue.number]);
  const setLabel = useEditsStore((state) => state.setLabel);
  const setReply = useEditsStore((state) => state.setReply);
  const discardEdits = useEditsStore((state) => state.discardEdits);
  const discardReplyEdit = useEditsStore((state) => state.discardReplyEdit);
  const selectIssue = useUiStore((state) => state.selectIssue);
  const draft = useDraftReply(issue.number);
  const reviewActions = useReviewActions();

  // The screen shows "the AI's value, unless the reviewer changed it". These are
  // derived on every render from the two sources of truth, never stored.
  const chosenLabel = getEffectiveLabel(issue, edits);
  const replyText = getEffectiveReply(issue, edits);

  // Only pending issues can still be changed.
  const isLocked = issue.status !== 'pending';

  const isDrafting = draft.state.status === 'streaming';

  // The buttons and the keyboard shortcuts run these SAME two functions. There is
  // no second code path for the keyboard that could forget a step (such as
  // stopping a running draft) or drift out of step with the buttons later.
  function approve(): void {
    // A streaming draft must not keep writing into a decided issue.
    draft.reset();
    reviewActions.approve(issue, chosenLabel, replyText);
  }

  function reject(): void {
    draft.reset();
    reviewActions.reject(issue, chosenLabel, replyText);
  }

  // The shortcuts follow the same conditions as the buttons: a decided issue is
  // locked, a decision is already on its way, a draft is half written. When a
  // condition does not hold, no handler is given and the key does nothing.
  const canDecide = !isLocked && !reviewActions.isSaving && !isDrafting;
  useShortcuts({
    approve: canDecide ? approve : undefined,
    reject: canDecide ? reject : undefined,
  });

  // Two stacked boxes: the scrolling content (`flex-1`, takes all the space that
  // is left) and the action bar (`shrink-0`, keeps its own height).
  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto p-6">
        <article className="mx-auto flex max-w-3xl flex-col gap-8">
          <IssueHeader issue={issue} />

          <ClassificationSection
            issue={issue}
            chosenLabel={chosenLabel}
            isLabelEdited={isLabelEdited(issue, edits)}
            onLabelChange={(label) => {
              setLabel(issue.number, label);
            }}
            disabled={isLocked}
          />

          <DuplicatesSection duplicates={issue.duplicates} onOpenIssue={selectIssue} />

          <ReplyEditor
            value={replyText}
            aiDraft={issue.reply}
            isEdited={isReplyEdited(issue, edits)}
            onChange={(reply) => {
              setReply(issue.number, reply);
            }}
            onRestore={() => {
              draft.reset();
              discardReplyEdit(issue.number);
            }}
            draftState={draft.state}
            onGenerate={() => {
              draft.start(replyText);
            }}
            onStop={draft.cancel}
            readOnly={isLocked}
          />
        </article>
      </div>

      <ReviewActions
        status={issue.status}
        hasEdits={hasEdits(issue, edits)}
        replyIsEmpty={replyText.trim() === ''}
        isSaving={reviewActions.isSaving}
        isDrafting={isDrafting}
        onApprove={approve}
        onReject={reject}
        onDiscardEdits={() => {
          // Stop a running draft first, or its next word would bring the
          // discarded edit straight back.
          draft.reset();
          discardEdits(issue.number);
        }}
      />
    </div>
  );
}
