import { memo } from 'react';
import type { Issue } from '../../domain/issue';
import { formatRelativeTime } from '../../lib/formatRelativeTime';
import { ConfidenceBadge, LabelBadge, StatusBadge } from '../ui/Badges';

type IssueRowProps = {
  issue: Issue;
  isSelected: boolean;
  now: number;
  onSelect: (issueNumber: number) => void;
};

// `memo` makes React skip re-rendering a row whose props did not change. With
// hundreds of rows, that keeps selecting one issue from redrawing all the rest.
const IssueRow = memo(function IssueRow({ issue, isSelected, now, onSelect }: IssueRowProps) {
  const duplicateCount = issue.duplicates.length;

  return (
    <button
      type="button"
      onClick={() => {
        onSelect(issue.number);
      }}
      aria-current={isSelected ? 'true' : undefined}
      className={`flex h-full w-full flex-col justify-center gap-1.5 border-b border-l-4 border-b-slate-200 px-4 text-left hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-600 ${
        isSelected ? 'border-l-sky-600 bg-sky-50' : 'border-l-transparent'
      }`}
    >
      <span className="truncate text-sm font-medium text-slate-900">{issue.title}</span>

      <span className="flex flex-wrap items-center gap-1.5">
        <LabelBadge label={issue.classification.label} />
        <ConfidenceBadge confidence={issue.classification.confidence} />
        <StatusBadge status={issue.status} />
      </span>

      <span className="truncate text-xs text-slate-500">
        #{issue.number} · {issue.author} · {formatRelativeTime(issue.createdAt, now)}
        {duplicateCount > 0
          ? ` · ${duplicateCount} possible duplicate${duplicateCount === 1 ? '' : 's'}`
          : ''}
      </span>
    </button>
  );
});

export default IssueRow;
