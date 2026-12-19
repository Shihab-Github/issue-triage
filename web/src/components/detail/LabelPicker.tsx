import { LABELS, type Label } from '../../domain/issue';
import { LabelBadge } from '../ui/Badges';

type LabelPickerProps = {
  // The label the AI proposed. It is marked so the reviewer can always see it,
  // even after choosing a different one.
  aiLabel: Label;
  // The label that is currently chosen (the AI's, or the reviewer's override).
  value: Label;
  onChange: (label: Label) => void;
  // True once the issue has been approved or rejected.
  disabled: boolean;
  // Radio buttons that share a name form one group. It must differ per issue.
  groupName: string;
};

/*
 * Pick exactly one label.
 *
 * Why radio buttons and not the filter bar's toggle chips? An issue has ONE
 * label. Chips (aria-pressed) allow any number to be on at once, which would
 * make an impossible state possible. Radio buttons make it impossible by design.
 *
 * Native <input type="radio"> gives us, with no extra code:
 *   - one Tab stop for the whole group, and Arrow keys to move inside it;
 *   - correct announcements ("bug, radio button, 1 of 3, selected");
 *   - <fieldset disabled> disabling all of them at once.
 * The input itself is visually hidden (sr-only) and the <label> around it is
 * drawn as a card. Tailwind's has-checked and has-focus-visible variants style
 * the card according to the hidden input's state.
 */
export default function LabelPicker({
  aiLabel,
  value,
  onChange,
  disabled,
  groupName,
}: LabelPickerProps) {
  return (
    <fieldset disabled={disabled}>
      <legend className="sr-only">Label for this issue</legend>
      <div className="flex flex-wrap gap-3">
        {LABELS.map((label) => {
          const isChosen = label === value;
          const isAiPick = label === aiLabel;

          return (
            <label
              key={label}
              className="relative flex min-w-32 cursor-pointer flex-col gap-1 rounded-md border border-slate-300 bg-white px-3 py-2 hover:bg-slate-50 has-checked:border-sky-600 has-checked:bg-sky-50 has-checked:ring-1 has-checked:ring-sky-600 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-sky-600 has-disabled:cursor-not-allowed has-disabled:opacity-60"
            >
              <input
                type="radio"
                name={groupName}
                value={label}
                checked={isChosen}
                onChange={() => {
                  onChange(label);
                }}
                className="sr-only"
              />
              <span className="flex items-center gap-2">
                {/* A text check mark, so "chosen" is not shown by colour alone. */}
                <span aria-hidden="true" className="w-3 text-sm font-bold text-sky-700">
                  {isChosen ? '✓' : ''}
                </span>
                <LabelBadge label={label} />
              </span>
              <span className="min-h-4 pl-5 text-xs text-slate-500">
                {isAiPick ? 'AI suggestion' : ''}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
