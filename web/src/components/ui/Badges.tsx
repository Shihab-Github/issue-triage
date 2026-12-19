import { isLowConfidence } from '../../domain/confidence';
import type { Label, ReviewStatus } from '../../domain/issue';

/*
 * Small coloured tags. Colour is never the only signal: every badge also
 * carries text, so people who cannot tell the colours apart lose nothing.
 */

const BADGE_BASE = 'inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium';

// `Record<Label, string>` forces an entry for EVERY label. If someone adds a
// fourth label to the domain, TypeScript refuses to compile until it is styled.
const LABEL_STYLES: Record<Label, string> = {
  bug: 'bg-rose-100 text-rose-800',
  feature: 'bg-violet-100 text-violet-800',
  question: 'bg-sky-100 text-sky-800',
};

const STATUS_STYLES: Record<ReviewStatus, string> = {
  pending: 'bg-slate-100 text-slate-700 ring-1 ring-slate-300 ring-inset',
  approved: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-slate-200 text-slate-600',
};

export function LabelBadge({ label }: { label: Label }) {
  return <span className={`${BADGE_BASE} ${LABEL_STYLES[label]}`}>{label}</span>;
}

export function StatusBadge({ status }: { status: ReviewStatus }) {
  return <span className={`${BADGE_BASE} ${STATUS_STYLES[status]}`}>{status}</span>;
}

export function ConfidenceBadge({ confidence }: { confidence: number }) {
  const percentage = Math.round(confidence * 100);

  if (isLowConfidence(confidence)) {
    return (
      <span className={`${BADGE_BASE} bg-amber-100 text-amber-900`}>
        {percentage}% · low confidence
      </span>
    );
  }
  return <span className={`${BADGE_BASE} bg-slate-100 text-slate-700`}>{percentage}%</span>;
}
