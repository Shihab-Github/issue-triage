import { useEffect, useState } from 'react';
import { fetchIssues, submitReview } from '../api/client';
import { ApiError, ContractError } from '../api/errors';
import { LABELS, type Issue } from '../domain/issue';

/*
 * A temporary panel that proves the mock backend works end to end: the real API
 * client sends real fetch requests, the mock answers them, and the schemas
 * validate the answers.
 *
 * It is replaced by the real issue queue in Milestone 4.
 */

// The three states a request can be in. A "discriminated union": the `status`
// field says which shape the object has, so TypeScript only lets you read
// `issues` when status is "success" and `message` when it is "error".
type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; issues: Issue[] };

function describeError(error: unknown): string {
  if (error instanceof ContractError) {
    return `${error.message} (${error.zodError.issues.length} problems)`;
  }
  if (error instanceof ApiError) {
    return error.message;
  }
  return 'Something unexpected went wrong.';
}

export default function MockApiCheck() {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [reloadCount, setReloadCount] = useState(0);
  const [isApproving, setIsApproving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    // An AbortController lets us cancel the request if the component goes away
    // or reloads before the answer arrives.
    const controller = new AbortController();

    fetchIssues(controller.signal).then(
      (issues) => {
        setState({ status: 'success', issues });
      },
      (error: unknown) => {
        // A cancelled request is expected, not an error to show.
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }
        setState({ status: 'error', message: describeError(error) });
      },
    );

    // The cleanup function runs before the effect runs again, and when the
    // component is removed. React's StrictMode also triggers it once in
    // development, which is a free check that this cleanup works.
    return () => {
      controller.abort();
    };
  }, [reloadCount]);

  // Reloading is started from an event (a button click), so that is where we
  // switch back to the loading state. Doing it inside the effect would cause an
  // extra, unnecessary render.
  function reloadIssues() {
    setState({ status: 'loading' });
    setReloadCount((count) => count + 1);
  }

  async function approveFirstPendingIssue(issues: Issue[]) {
    const target = issues.find((issue) => issue.status === 'pending');
    if (target === undefined) {
      setMessage('There are no pending issues left.');
      return;
    }

    setIsApproving(true);
    setMessage(null);
    try {
      await submitReview(target.number, {
        status: 'approved',
        label: target.classification.label,
        reply: 'Thanks for the report!',
      });
      setMessage(`Issue #${target.number} was approved. The list was reloaded.`);
      reloadIssues();
    } catch (error) {
      setMessage(`Could not approve #${target.number}: ${describeError(error)}`);
    } finally {
      setIsApproving(false);
    }
  }

  if (state.status === 'loading') {
    return (
      <p role="status" className="mt-4 text-sm text-slate-500">
        Loading issues from the mock backend...
      </p>
    );
  }

  if (state.status === 'error') {
    return (
      <p
        role="alert"
        className="mt-4 rounded border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
      >
        {state.message}
      </p>
    );
  }

  const { issues } = state;
  const pendingCount = issues.filter((issue) => issue.status === 'pending').length;
  const approvedCount = issues.filter((issue) => issue.status === 'approved').length;
  const rejectedCount = issues.filter((issue) => issue.status === 'rejected').length;
  const lowConfidenceCount = issues.filter((issue) => issue.classification.confidence < 0.6).length;
  const withDuplicatesCount = issues.filter((issue) => issue.duplicates.length > 0).length;

  return (
    <div className="mt-4 space-y-4">
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <dt className="text-slate-500">Total issues</dt>
          <dd className="text-xl font-semibold">{issues.length}</dd>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <dt className="text-slate-500">Pending / approved / rejected</dt>
          <dd className="text-xl font-semibold">
            {pendingCount} / {approvedCount} / {rejectedCount}
          </dd>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <dt className="text-slate-500">Low confidence</dt>
          <dd className="text-xl font-semibold">{lowConfidenceCount}</dd>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <dt className="text-slate-500">With duplicates</dt>
          <dd className="text-xl font-semibold">{withDuplicatesCount}</dd>
        </div>
      </dl>

      <p className="text-sm text-slate-600">
        By label:{' '}
        {LABELS.map((label) => (
          <span key={label} className="mr-3">
            <strong>{label}</strong>{' '}
            {issues.filter((issue) => issue.classification.label === label).length}
          </span>
        ))}
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => {
            setMessage(null);
            reloadIssues();
          }}
          className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-100"
        >
          Reload issues
        </button>
        <button
          type="button"
          disabled={isApproving}
          onClick={() => {
            void approveFirstPendingIssue(issues);
          }}
          className="rounded bg-slate-900 px-3 py-1.5 text-sm text-white hover:bg-slate-700 disabled:opacity-50"
        >
          {isApproving ? 'Approving...' : 'Approve first pending issue'}
        </button>
        {message === null ? null : (
          <p role="status" className="text-sm text-slate-600">
            {message}
          </p>
        )}
      </div>

      <table className="w-full overflow-hidden rounded-lg border border-slate-200 bg-white text-left text-sm">
        <caption className="sr-only">The five newest issues</caption>
        <thead className="bg-slate-100 text-xs text-slate-500 uppercase">
          <tr>
            <th className="px-3 py-2">#</th>
            <th className="px-3 py-2">Title</th>
            <th className="px-3 py-2">Label</th>
            <th className="px-3 py-2">Confidence</th>
            <th className="px-3 py-2">Status</th>
          </tr>
        </thead>
        <tbody>
          {issues.slice(0, 5).map((issue) => (
            <tr key={issue.number} className="border-t border-slate-200">
              <td className="px-3 py-2">{issue.number}</td>
              <td className="px-3 py-2">{issue.title}</td>
              <td className="px-3 py-2">{issue.classification.label}</td>
              <td className="px-3 py-2">{Math.round(issue.classification.confidence * 100)}%</td>
              <td className="px-3 py-2">{issue.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
