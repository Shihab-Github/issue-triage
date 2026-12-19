import { useId } from 'react';
import DetailSection from './DetailSection';

type ReplyEditorProps = {
  // The text shown in the editor (the AI's draft, or the reviewer's version).
  value: string;
  // The AI's original draft. null means the AI has not written one yet.
  aiDraft: string | null;
  isEdited: boolean;
  onChange: (reply: string) => void;
  onRestore: () => void;
  // True once the issue has been approved or rejected: the text is shown, not editable.
  readOnly: boolean;
};

/*
 * The reply that will be posted on GitHub if the reviewer approves.
 *
 * This is a CONTROLLED text area: React owns the text (`value`) and every key
 * press goes through `onChange`. The edit therefore lives in our store, which is
 * why it survives switching to another issue and back.
 */
export default function ReplyEditor({
  value,
  aiDraft,
  isEdited,
  onChange,
  onRestore,
  readOnly,
}: ReplyEditorProps) {
  const textareaId = useId();
  const helpId = useId();

  let helpText: string;
  if (readOnly) {
    helpText = 'This issue has already been reviewed, so the reply can no longer be changed.';
  } else if (aiDraft === null) {
    helpText = 'The AI has not drafted a reply yet. Write one, or leave it empty to send none.';
  } else {
    helpText = 'Edit the draft as needed. It is posted exactly as written when you approve.';
  }

  return (
    <DetailSection title="Draft reply">
      <label htmlFor={textareaId} className="sr-only">
        Reply to post on GitHub
      </label>
      <textarea
        id={textareaId}
        aria-describedby={helpId}
        value={value}
        readOnly={readOnly}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        rows={10}
        className="block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-600 read-only:bg-slate-50 read-only:text-slate-700"
      />

      <div className="mt-2 flex items-start justify-between gap-4">
        <p id={helpId} className="text-sm text-slate-500">
          {helpText}
        </p>

        {isEdited && !readOnly && (
          <button
            type="button"
            onClick={onRestore}
            className="shrink-0 rounded text-sm font-medium text-sky-700 underline hover:text-sky-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
          >
            {aiDraft === null ? 'Clear reply' : 'Restore AI draft'}
          </button>
        )}
      </div>
    </DetailSection>
  );
}
