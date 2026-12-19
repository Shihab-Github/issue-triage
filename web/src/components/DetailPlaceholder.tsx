import { useIssuesQuery } from '../api/queries';
import { useUiStore } from '../store/uiStore';

/*
 * A stand-in for the right-hand pane. It only proves that selecting a row in
 * the queue works. Milestone 5 replaces it with the real detail pane.
 */
export default function DetailPlaceholder() {
  const selectedIssueNumber = useUiStore((state) => state.selectedIssueNumber);
  const { data } = useIssuesQuery();

  const selectedIssue =
    selectedIssueNumber === null
      ? undefined
      : data?.find((issue) => issue.number === selectedIssueNumber);

  if (selectedIssue === undefined) {
    return <p className="text-sm text-slate-500">Select an issue from the queue to review it.</p>;
  }

  return (
    <div>
      <p className="text-sm text-slate-500">#{selectedIssue.number}</p>
      <h2 className="mt-1 text-xl font-semibold">{selectedIssue.title}</h2>
      <p className="mt-4 text-sm whitespace-pre-wrap text-slate-700">{selectedIssue.body}</p>
      <p className="mt-8 text-sm text-slate-500">
        Labels, duplicates and the draft reply will appear here (Milestone 5).
      </p>
    </div>
  );
}
