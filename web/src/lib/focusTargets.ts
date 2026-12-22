import { SEARCH_INPUT_ID } from './shortcuts';

/*
 * Moving keyboard focus on purpose.
 *
 * WHY THIS FILE EXISTS. Focus is the "cursor" of keyboard and screen reader users:
 * it decides where the next key press goes and what gets read aloud. When the
 * element that has focus disappears (the Approve button is replaced as soon as
 * the next issue opens), the browser drops focus on the page itself, and the user
 * is silently thrown back to the top. Whenever the interface changes under the
 * user's focus, we have to put focus somewhere sensible ourselves.
 *
 * The elements are found by id, because the places that need to move focus (a
 * keyboard shortcut, a decision, a skip link) live far from the components that
 * own those elements.
 */

export const QUEUE_LISTBOX_ID = 'issue-queue-listbox';
export const QUEUE_EMPTY_ID = 'issue-queue-empty';
export const DETAIL_PANE_ID = 'issue-detail';

// Every option needs an id so the listbox can point at the active one
// (aria-activedescendant). It is derived from the issue number.
export function optionDomId(issueNumber: number): string {
  return `issue-option-${issueNumber}`;
}

// Focus the first of these that exists. Returns whether something took the focus.
function focusFirstExisting(ids: readonly string[]): boolean {
  for (const id of ids) {
    const element = document.getElementById(id);
    if (element !== null) {
      // preventScroll: the list scrolls to the selected row itself. Letting
      // focus() scroll too would fight with that.
      element.focus({ preventScroll: true });
      return true;
    }
  }
  return false;
}

// Back to the queue. If no issue matches the filters, the list is not on screen;
// then the "no issues match" message, and as a last resort the search box.
export function focusQueue(): boolean {
  return focusFirstExisting([QUEUE_LISTBOX_ID, QUEUE_EMPTY_ID, SEARCH_INPUT_ID]);
}

export function focusDetail(): boolean {
  return focusFirstExisting([DETAIL_PANE_ID]);
}
