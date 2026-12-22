import { useEffect, useId, useRef } from 'react';
import { SHORTCUTS, type ShortcutDefinition } from '../lib/shortcuts';
import { useUiStore } from '../store/uiStore';
import Kbd from './ui/Kbd';

// Splits the flat shortcut table into its groups, keeping the order in which each
// group first appears.
function groupShortcuts(
  shortcuts: readonly ShortcutDefinition[],
): Array<{ title: string; items: ShortcutDefinition[] }> {
  const groups: Array<{ title: string; items: ShortcutDefinition[] }> = [];
  for (const shortcut of shortcuts) {
    const existing = groups.find((group) => group.title === shortcut.group);
    if (existing === undefined) {
      groups.push({ title: shortcut.group, items: [shortcut] });
    } else {
      existing.items.push(shortcut);
    }
  }
  return groups;
}

const GROUPS = groupShortcuts(SHORTCUTS);

// The small button in the header that opens the dialog, for people who do not
// know the "?" key yet (and for touch screens, which have no keyboard).
export function KeyboardHelpButton() {
  const setHelpOpen = useUiStore((state) => state.setHelpOpen);

  return (
    <button
      type="button"
      aria-keyshortcuts="?"
      onClick={() => {
        setHelpOpen(true);
      }}
      className="flex items-center gap-2 rounded border border-slate-300 bg-white px-2.5 py-1 text-sm text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
    >
      Shortcuts
      <Kbd decorative className="border-slate-300 bg-slate-50 text-slate-600">
        ?
      </Kbd>
    </button>
  );
}

/*
 * The list of keyboard shortcuts, in a modal dialog.
 *
 * It uses the browser's own <dialog> element. Opened with showModal(), the
 * browser itself:
 *   - puts it above everything else on the page;
 *   - keeps Tab inside it (focus cannot wander into the page behind);
 *   - makes the page behind unreachable for clicks and for screen readers;
 *   - closes it on Escape;
 *   - returns focus to whatever had it before, when it closes.
 * Building those five behaviours by hand is a classic source of accessibility
 * bugs, and here they cost nothing.
 */
export default function KeyboardHelp() {
  const isOpen = useUiStore((state) => state.isHelpOpen);
  const setHelpOpen = useUiStore((state) => state.setHelpOpen);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // Our store says whether the dialog SHOULD be open; the <dialog> element has
  // its own idea of whether it is. This effect brings the element in line.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) {
      return;
    }
    if (isOpen && !dialog.open) {
      dialog.showModal();
    }
    if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      // Fires however the dialog closes (Escape, our button, close()). Telling
      // the store keeps it in line with the element, in the other direction.
      onClose={() => {
        setHelpOpen(false);
      }}
      // The dark area around a modal dialog (the backdrop) counts as part of the
      // <dialog> element, so a click whose target is the dialog itself, and not
      // something inside it, is a click outside the box.
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          event.currentTarget.close();
        }
      }}
      className="m-auto w-[28rem] max-w-[calc(100vw-2rem)] rounded-lg border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-900/40"
    >
      <div className="p-6">
        <h2 id={titleId} className="text-lg font-semibold">
          Keyboard shortcuts
        </h2>

        <div className="mt-4 space-y-5">
          {GROUPS.map((group) => (
            <section key={group.title}>
              <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                {group.title}
              </h3>
              <dl className="mt-2 space-y-2">
                {group.items.map((shortcut) => (
                  <div key={shortcut.action} className="flex items-center justify-between gap-4">
                    <dt className="text-sm text-slate-700">{shortcut.description}</dt>
                    <dd>
                      <Kbd className="border-slate-300 bg-slate-50 text-slate-700">
                        {shortcut.key}
                      </Kbd>
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>

        <p className="mt-5 text-xs text-slate-500">
          Shortcuts pause while you type in a box. Press Esc to leave the search box and use them
          again.
        </p>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={() => {
              setHelpOpen(false);
            }}
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
          >
            Close
          </button>
        </div>
      </div>
    </dialog>
  );
}
