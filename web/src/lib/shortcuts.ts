/*
 * Keyboard shortcuts: the single table that defines them, and the pure function
 * that decides what a key press means.
 *
 * Nothing in this file touches the DOM or React. The caller describes the key
 * press as a plain object (KeyEventInfo) and gets back an action name, or null
 * for "this key is not for us". Because it is pure, every rule below can be
 * tested with plain objects, without a browser.
 */

export type ShortcutAction = 'next' | 'previous' | 'approve' | 'reject' | 'search' | 'help';

export type ShortcutDefinition = {
  action: ShortcutAction;
  // The character the key produces (event.key), in lower case.
  key: string;
  // Shown in the help dialog.
  description: string;
  // The help dialog lists shortcuts in these groups, in this order.
  group: 'Move through the queue' | 'Decide' | 'General';
  // Holding a key down makes the browser fire it again and again (about 30 times
  // a second). That is what you want for "next issue", and a disaster for
  // "approve": one long press would approve a whole page of issues unseen.
  repeatable: boolean;
};

// The one source of truth. The help dialog renders THIS table, and the matching
// function below reads THIS table, so the two cannot disagree.
export const SHORTCUTS: readonly ShortcutDefinition[] = [
  {
    action: 'next',
    key: 'j',
    description: 'Next issue',
    group: 'Move through the queue',
    repeatable: true,
  },
  {
    action: 'previous',
    key: 'k',
    description: 'Previous issue',
    group: 'Move through the queue',
    repeatable: true,
  },
  {
    action: 'search',
    key: '/',
    description: 'Search the queue',
    group: 'Move through the queue',
    repeatable: false,
  },
  {
    action: 'approve',
    key: 'a',
    description: 'Approve the open issue',
    group: 'Decide',
    repeatable: false,
  },
  {
    action: 'reject',
    key: 'x',
    description: 'Reject the open issue',
    group: 'Decide',
    repeatable: false,
  },
  {
    action: 'help',
    key: '?',
    description: 'Show or hide this help',
    group: 'General',
    repeatable: false,
  },
];

// The id of the search box, so the "/" shortcut can find it.
export const SEARCH_INPUT_ID = 'issue-search';

// What we need to know about the element that had focus when the key was pressed.
export type KeyTarget = {
  tagName: string;
  // The `type` of an <input> ("text", "checkbox", ...), otherwise null.
  inputType: string | null;
  isContentEditable: boolean;
};

export type KeyEventInfo = {
  // event.key: the character the key produced, in the user's keyboard layout.
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  // True when the browser is repeating the key because it is held down.
  repeat: boolean;
  target: KeyTarget | null;
};

// <input> types where the user does NOT type text, so letters are free to be
// shortcuts. Everything else (text, search, email, number, ...) takes typing.
const INPUT_TYPES_WITHOUT_TYPING = new Set([
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
  'image',
  'file',
  'range',
  'color',
]);

// Is the user typing into this element right now? If so, a letter they press is
// text, not a command. Without this rule, typing the reply "Thanks, fixed" would
// approve the issue at the "a" and reject it at the "x" in "next release".
export function isTypingTarget(target: KeyTarget | null): boolean {
  if (target === null) {
    return false;
  }
  if (target.isContentEditable) {
    return true;
  }

  const tagName = target.tagName.toUpperCase();
  if (tagName === 'TEXTAREA') {
    return true;
  }
  // A <select> uses letters for type-ahead: pressing "a" jumps to the first
  // option starting with "a". Taking that key away would break the control.
  if (tagName === 'SELECT') {
    return true;
  }
  if (tagName === 'INPUT') {
    const inputType = (target.inputType ?? 'text').toLowerCase();
    return !INPUT_TYPES_WITHOUT_TYPING.has(inputType);
  }
  return false;
}

// What does this key press mean? Returns null when it is not a shortcut.
export function actionForKeyEvent(event: KeyEventInfo): ShortcutAction | null {
  // Ctrl, Cmd and Alt combinations belong to the browser and the operating
  // system (Cmd+A is "select all"). Shift is deliberately NOT checked: on a
  // German keyboard "/" is Shift+7 and "?" is Shift+ß, so refusing Shift would
  // make those shortcuts impossible to press.
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return null;
  }

  if (isTypingTarget(event.target)) {
    return null;
  }

  // Caps Lock turns "a" into "A". The shortcut should still work.
  const pressedKey = event.key.toLowerCase();
  const shortcut = SHORTCUTS.find((candidate) => candidate.key === pressedKey);
  if (shortcut === undefined) {
    return null;
  }

  if (event.repeat && !shortcut.repeatable) {
    return null;
  }

  return shortcut.action;
}
