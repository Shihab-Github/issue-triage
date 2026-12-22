import IssueDetail from './components/detail/IssueDetail';
import KeyboardHelp, { KeyboardHelpButton } from './components/KeyboardHelp';
import PendingCount from './components/PendingCount';
import ReviewFailures from './components/ReviewFailures';
import SavingIndicator from './components/SavingIndicator';
import IssueQueue from './components/queue/IssueQueue';
import { useQueueShortcuts } from './hooks/useQueueShortcuts';

export default function App() {
  useQueueShortcuts();

  return (
    <div className="flex h-full flex-col bg-slate-50 text-slate-900">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3">
        <div className="flex items-baseline gap-4">
          <h1 className="text-lg font-semibold">Issue Triage</h1>
          <PendingCount />
          <SavingIndicator />
        </div>
        <div className="flex items-center gap-4">
          <p className="text-sm text-slate-500">Review the AI's work before it reaches GitHub</p>
          <KeyboardHelpButton />
        </div>
      </header>

      <ReviewFailures />

      <main className="flex min-h-0 flex-1">
        {/* The queue pane is a flex column so its list can fill the remaining
            height and scroll on its own. */}
        <aside
          aria-label="Issue queue"
          className="flex min-h-0 w-[26rem] shrink-0 flex-col border-r border-slate-200 bg-white"
        >
          <IssueQueue />
        </aside>

        {/* The detail pane scrolls inside itself, so this section only has to
            give it a box to fill. `min-h-0` lets a flex child shrink below its
            content's height, which is what makes inner scrolling possible. */}
        <section aria-label="Issue detail" className="min-h-0 flex-1">
          <IssueDetail />
        </section>
      </main>

      <KeyboardHelp />
    </div>
  );
}
