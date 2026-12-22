import Announcer from './components/Announcer';
import IssueDetail from './components/detail/IssueDetail';
import KeyboardHelp, { KeyboardHelpButton } from './components/KeyboardHelp';
import PendingCount from './components/PendingCount';
import ReviewFailures from './components/ReviewFailures';
import SavingIndicator from './components/SavingIndicator';
import SkipLinks from './components/SkipLinks';
import ThemeSelect from './components/ThemeSelect';
import IssueQueue from './components/queue/IssueQueue';
import { useQueueShortcuts } from './hooks/useQueueShortcuts';
import { useThemeEffect } from './hooks/useThemeEffect';
import { DETAIL_PANE_ID } from './lib/focusTargets';

export default function App() {
  useQueueShortcuts();
  useThemeEffect();

  return (
    <div className="flex h-full flex-col bg-canvas text-fg">
      <SkipLinks />

      <header className="flex items-center justify-between border-b border-line bg-surface px-6 py-3">
        <div className="flex items-baseline gap-4">
          <h1 className="text-lg font-semibold">Issue Triage</h1>
          <PendingCount />
          <SavingIndicator />
        </div>
        <div className="flex items-center gap-4">
          <p className="text-sm text-fg-muted">Review the AI's work before it reaches GitHub</p>
          <ThemeSelect />
          <KeyboardHelpButton />
        </div>
      </header>

      <ReviewFailures />

      <main className="flex min-h-0 flex-1">
        {/* The queue pane is a flex column so its list can fill the remaining
            height and scroll on its own. */}
        <aside
          aria-label="Issue queue"
          className="flex min-h-0 w-[26rem] shrink-0 flex-col border-r border-line bg-surface"
        >
          <IssueQueue />
        </aside>

        {/* The detail pane scrolls inside itself, so this section only has to
            give it a box to fill. `min-h-0` lets a flex child shrink below its
            content's height, which is what makes inner scrolling possible. */}
        <section
          id={DETAIL_PANE_ID}
          aria-label="Issue detail"
          // Focusable by script only (so the skip link can land here), not a Tab stop.
          tabIndex={-1}
          className="min-h-0 flex-1 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
        >
          <IssueDetail />
        </section>
      </main>

      <KeyboardHelp />
      <Announcer />
    </div>
  );
}
