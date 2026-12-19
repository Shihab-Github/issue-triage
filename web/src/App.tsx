import ContractCheck from './components/ContractCheck';
import MockApiCheck from './components/MockApiCheck';

export default function App() {
  return (
    <div className="flex h-full flex-col bg-slate-50 text-slate-900">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3">
        <h1 className="text-lg font-semibold">Issue Triage</h1>
        <p className="text-sm text-slate-500">Review the AI's work before it reaches GitHub</p>
      </header>

      <main className="flex min-h-0 flex-1">
        <aside
          aria-label="Issue queue"
          className="w-96 shrink-0 overflow-y-auto border-r border-slate-200 bg-white p-4"
        >
          <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Queue</h2>
          <p className="mt-2 text-sm text-slate-500">
            Issues waiting for review will appear here (Milestone 4).
          </p>
        </aside>

        <section aria-label="Issue detail" className="flex-1 overflow-y-auto p-6">
          <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Issue under review
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Labels, duplicates and the draft reply will appear here (Milestone 5).
          </p>

          <h2 className="mt-8 text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Mock backend check (Milestone 3)
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            The real API client loads issues from the mock backend, which answers like the Go server
            will.
          </p>
          <MockApiCheck />

          <h2 className="mt-8 text-xs font-semibold tracking-wide text-slate-500 uppercase">
            API contract check (Milestone 2)
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Two sample payloads run through the same schema the API client uses.
          </p>
          <ContractCheck />
        </section>
      </main>
    </div>
  );
}
