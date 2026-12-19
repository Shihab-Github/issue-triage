import { isLowConfidence } from '../../domain/confidence';
import type { Issue, Label } from '../../domain/issue';
import { ConfidenceBadge } from '../ui/Badges';
import DetailSection from './DetailSection';
import LabelPicker from './LabelPicker';

type ClassificationSectionProps = {
  issue: Issue;
  // The label currently chosen (AI's or reviewer's).
  chosenLabel: Label;
  isLabelEdited: boolean;
  onLabelChange: (label: Label) => void;
  disabled: boolean;
};

/*
 * Everything a reviewer needs to judge the AI's label: what it chose, how sure
 * it was, why it says so, and a way to overrule it.
 */
export default function ClassificationSection({
  issue,
  chosenLabel,
  isLabelEdited,
  onLabelChange,
  disabled,
}: ClassificationSectionProps) {
  const { classification } = issue;
  const lowConfidence = isLowConfidence(classification.confidence);

  return (
    <DetailSection
      title="AI classification"
      description="Check the label against the issue text. Change it if the AI is wrong."
    >
      <div className="flex items-center gap-2 text-sm text-slate-700">
        <span>Confidence</span>
        <ConfidenceBadge confidence={classification.confidence} />
      </div>

      {/* Why the AI chose its label. We show it because a reviewer can only
          judge a label if they can see the reasoning behind it. */}
      <blockquote className="mt-3 border-l-4 border-slate-300 pl-3 text-sm text-slate-700">
        {classification.reason}
      </blockquote>

      {lowConfidence && (
        <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          The AI is unsure about this label. Read the issue carefully before approving.
        </p>
      )}

      <div className="mt-4">
        <LabelPicker
          aiLabel={classification.label}
          value={chosenLabel}
          onChange={onLabelChange}
          disabled={disabled}
          groupName={`label-issue-${issue.number}`}
        />
      </div>

      {/* role="status" announces this text when it appears, so a screen reader
          user learns that their change registered. */}
      <p role="status" className="mt-2 min-h-5 text-sm text-slate-600">
        {isLabelEdited
          ? `You changed the label from ${classification.label} to ${chosenLabel}.`
          : ''}
      </p>
    </DetailSection>
  );
}
