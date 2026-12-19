import { useState } from 'react';
import type { Issue } from '../../domain/issue';
import { formatRelativeTime } from '../../lib/formatRelativeTime';
import { StatusBadge } from '../ui/Badges';

/*
 * The top of the pane: which issue this is, who wrote it, and what they wrote.
 *
 * The body is rendered as plain text, never as HTML. React escapes text it
 * renders, so a body containing "<script>" is shown literally and cannot run.
 * That matters: issue bodies are written by strangers on the internet.
 * `whitespace-pre-wrap` keeps the author's line breaks.
 */
export default function IssueHeader({ issue }: { issue: Issue }) {
  const [now] = useState(() => Date.now());

  return (
    <header>
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <span>#{issue.number}</span>
        <StatusBadge status={issue.status} />
      </div>
      <h2 className="mt-1 text-xl font-semibold text-slate-900">{issue.title}</h2>
      <p className="mt-1 text-sm text-slate-500">
        Opened by {issue.author} {formatRelativeTime(issue.createdAt, now)}
      </p>
      <p className="mt-4 text-sm whitespace-pre-wrap text-slate-800">{issue.body}</p>
    </header>
  );
}
