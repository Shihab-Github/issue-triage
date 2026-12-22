import { memo } from 'react';
import type { Issue } from '../../domain/issue';
import { optionDomId } from '../../lib/focusTargets';
import { formatRelativeTime } from '../../lib/formatRelativeTime';
import { ConfidenceBadge, LabelBadge, StatusBadge } from '../ui/Badges';

type IssueRowProps = {
  issue: Issue;
  isSelected: boolean;
  now: number;
  // "Item N of M": the row's place in the whole list, not just the rendered part.
  position: number;
  listSize: number;
  onSelect: (issueNumber: number) => void;
};

/*
 * One row of the queue.
 *
 * It is an ARIA "option": one choice inside a listbox. It is NOT a button and has
 * no tab stop of its own. The listbox as a whole takes the keyboard focus and
 * points at the active option with aria-activedescendant (see IssueList). That
 * is what lets arrow keys move through the list while Tab skips over it.
 *
 * `aria-selected` is the real "this is the open issue" state. The old
 * `aria-current` is not announced as a selection by screen readers.
 *
 * `memo` makes React skip re-rendering a row whose props did not change. With
 * hundreds of rows, that keeps selecting one issue from redrawing all the rest.
 */
const IssueRow = memo(function IssueRow({
  issue,
  isSelected,
  now,
  position,
  listSize,
  onSelect,
}: IssueRowProps) {
  const duplicateCount = issue.duplicates.length;

  return (
    <div
      id={optionDomId(issue.number)}
      role="option"
      aria-selected={isSelected}
      // Most rows are not in the page at any moment (virtualization), so a
      // screen reader cannot count them. These two numbers tell it
      // "item 57 of 196" anyway.
      aria-posinset={position}
      aria-setsize={listSize}
      onClick={() => {
        onSelect(issue.number);
      }}
      className={`flex h-full w-full cursor-pointer flex-col justify-center gap-1.5 border-b border-l-4 border-b-slate-200 px-4 text-left hover:bg-hover ${
        isSelected ? 'border-l-sky-600 bg-accent-soft' : 'border-l-transparent'
      }`}
    >
      <span className="truncate text-sm font-medium text-fg">{issue.title}</span>

      <span className="flex flex-wrap items-center gap-1.5">
        <LabelBadge label={issue.classification.label} />
        <ConfidenceBadge confidence={issue.classification.confidence} />
        <StatusBadge status={issue.status} />
      </span>

      <span className="truncate text-xs text-fg-muted">
        #{issue.number} · {issue.author} · {formatRelativeTime(issue.createdAt, now)}
        {duplicateCount > 0
          ? ` · ${duplicateCount} possible duplicate${duplicateCount === 1 ? '' : 's'}`
          : ''}
      </span>
    </div>
  );
});

export default IssueRow;
