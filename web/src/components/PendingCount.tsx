import { useIssuesQuery } from '../api/queries';

// Shown in the header. It uses the same query as the queue. TanStack Query
// notices both ask for ['issues'] and sends ONE request for the two of them.
export default function PendingCount() {
  const { data } = useIssuesQuery();

  if (data === undefined) {
    return null;
  }

  const pendingCount = data.filter((issue) => issue.status === 'pending').length;

  return (
    <p className="text-sm text-slate-600">
      <strong className="font-semibold text-slate-900">{pendingCount}</strong> pending review
    </p>
  );
}
