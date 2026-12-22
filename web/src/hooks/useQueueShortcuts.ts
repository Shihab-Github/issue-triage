import { focusQueue } from '../lib/focusTargets';
import { pickNeighbourIssueNumber, type Direction } from '../lib/queueNavigation';
import { SEARCH_INPUT_ID } from '../lib/shortcuts';
import { useUiStore } from '../store/uiStore';
import { useShortcuts } from './useShortcuts';
import { useVisibleIssues } from './useVisibleIssues';

/*
 * The shortcuts that work anywhere in the app, whatever is open: moving through
 * the queue, jumping to the search box, and showing the help.
 *
 * The decision shortcuts ("a" and "x") are NOT here. They need the open issue's
 * label and reply, so they are registered by the detail pane, next to that data.
 */
export function useQueueShortcuts(): void {
  const visibleIssues = useVisibleIssues();
  const selectedIssueNumber = useUiStore((state) => state.selectedIssueNumber);
  const selectIssue = useUiStore((state) => state.selectIssue);
  const setHelpOpen = useUiStore((state) => state.setHelpOpen);

  function moveSelection(direction: Direction): void {
    const target = pickNeighbourIssueNumber(visibleIssues, selectedIssueNumber, direction);
    if (target !== null) {
      selectIssue(target);
    }
    // Put the keyboard focus on the queue. If it stayed on, say, a filter chip,
    // a screen reader would say nothing about the newly opened issue; focus
    // inside the list makes it read the active row aloud.
    focusQueue();
  }

  function focusSearch(): void {
    const input = document.getElementById(SEARCH_INPUT_ID);
    if (input instanceof HTMLInputElement) {
      input.focus();
      // Select what is already typed, so the next key replaces it.
      input.select();
    }
  }

  useShortcuts({
    next: () => {
      moveSelection('next');
    },
    previous: () => {
      moveSelection('previous');
    },
    search: focusSearch,
    help: () => {
      // Read the live value: the dialog may have been closed with Escape, which
      // this render does not know about yet.
      setHelpOpen(!useUiStore.getState().isHelpOpen);
    },
  });
}
