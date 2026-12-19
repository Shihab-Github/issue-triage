import type { Issue, Label } from '../domain/issue';

/*
 * The reviewer's edits to one issue.
 *
 * We store ONLY what the human changed, never a full copy of the issue. A field
 * that is missing (undefined) means "the reviewer has not touched this, use what
 * the AI proposed". That gives us three useful properties for free:
 *
 *   1. The AI's original proposal is never overwritten, so "restore the AI
 *      draft" is just "forget the edit".
 *   2. If the server data refreshes, untouched fields follow the new data.
 *   3. "Has the reviewer changed anything?" is a simple comparison.
 *
 * Everything in this file is a pure function: same inputs, same output, no
 * reading or changing anything else.
 */
export type IssueEdits = {
  label?: Label;
  reply?: string;
};

// The label the reviewer will approve: their choice if they made one,
// otherwise the AI's.
export function getEffectiveLabel(issue: Issue, edits: IssueEdits | undefined): Label {
  if (edits === undefined) {
    return issue.classification.label;
  }
  if (edits.label === undefined) {
    return issue.classification.label;
  }
  return edits.label;
}

// The reply text the reviewer will approve. A missing draft (null) is shown as
// an empty string, because a text area always needs a string.
export function getEffectiveReply(issue: Issue, edits: IssueEdits | undefined): string {
  if (edits === undefined) {
    return issue.reply ?? '';
  }
  if (edits.reply === undefined) {
    return issue.reply ?? '';
  }
  return edits.reply;
}

// Compares with the AI's value instead of checking "was an edit stored?".
// That way, typing a change and then typing it back counts as "no change".
export function isLabelEdited(issue: Issue, edits: IssueEdits | undefined): boolean {
  return getEffectiveLabel(issue, edits) !== issue.classification.label;
}

export function isReplyEdited(issue: Issue, edits: IssueEdits | undefined): boolean {
  return getEffectiveReply(issue, edits) !== (issue.reply ?? '');
}

export function hasEdits(issue: Issue, edits: IssueEdits | undefined): boolean {
  return isLabelEdited(issue, edits) || isReplyEdited(issue, edits);
}
