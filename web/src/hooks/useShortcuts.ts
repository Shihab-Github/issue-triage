import { useEffect, useEffectEvent } from 'react';
import { actionForKeyEvent, type ShortcutAction } from '../lib/shortcuts';
import { useUiStore } from '../store/uiStore';

// For each action, what to do. A missing entry means "this component does not
// handle that action right now", so the key is left alone.
export type ShortcutHandlers = {
  [action in ShortcutAction]?: (() => void) | undefined;
};

/*
 * Listens for key presses on the whole page and runs the matching handler.
 *
 * Several components can call this hook, each with the handlers it owns: the
 * queue handles "j" and "k", the detail pane handles "a" and "x". Each handler
 * is defined next to the data it needs, and each listener ignores actions it
 * has no handler for.
 *
 * The listener is on `document`, not on one element, because shortcuts have to
 * work wherever the focus happens to be.
 */
export function useShortcuts(handlers: ShortcutHandlers): void {
  // THE PROBLEM THIS SOLVES. The handlers close over the current render's data
  // (the selected issue, the typed reply). A listener registered once would keep
  // using the data from the render it was created in, and "approve" would send
  // a stale reply. Re-registering the listener on every render would fix that,
  // but wastefully.
  //
  // useEffectEvent wraps a function so that it always runs the LATEST version of
  // its code, while its identity never changes. The effect below can therefore
  // register it once and never has to re-subscribe.
  const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
    // Another listener already used this key.
    if (event.defaultPrevented) {
      return;
    }

    const target = event.target instanceof HTMLElement ? event.target : null;
    const action = actionForKeyEvent({
      key: event.key,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      altKey: event.altKey,
      repeat: event.repeat,
      target:
        target === null
          ? null
          : {
              tagName: target.tagName,
              inputType: target instanceof HTMLInputElement ? target.type : null,
              isContentEditable: target.isContentEditable,
            },
    });
    if (action === null) {
      return;
    }

    const handler = handlers[action];
    if (handler === undefined) {
      return;
    }

    // While the help dialog is open, the page behind it is meant to be out of
    // reach. The browser blocks clicks there, but key presses still arrive at
    // `document`, so "j" would silently move the selection behind the dialog.
    // Only "?" (to close it) is allowed through.
    if (useUiStore.getState().isHelpOpen && action !== 'help') {
      return;
    }

    // We are using this key: stop the browser from doing its own thing with it.
    // For "/" that matters a lot: Firefox opens its quick-find bar on "/", and
    // for us the focus is about to move to the search box, where an un-cancelled
    // key press would type a "/" into it.
    event.preventDefault();
    handler();
  });

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);
}
