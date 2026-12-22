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
  bug: 'bg-danger-soft text-danger-fg',
  feature: 'bg-feature-soft text-feature-fg',
  question: 'bg-info-soft text-info-fg',
};

const STATUS_STYLES: Record<ReviewStatus, string> = {
  pending: 'bg-sunken text-fg-soft ring-1 ring-line-strong ring-inset',
  approved: 'bg-success-soft text-success-fg',
  rejected: 'bg-sunken-strong text-fg-muted',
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
      <span className={`${BADGE_BASE} bg-warning-soft text-warning-fg`}>
        {percentage}% · low confidence
      </span>
    );
  }
  return <span className={`${BADGE_BASE} bg-sunken text-fg-soft`}>{percentage}%</span>;
}
