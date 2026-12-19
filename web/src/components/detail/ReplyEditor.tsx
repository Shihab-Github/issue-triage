import { useEffect, useId, useRef } from 'react';
import type { DraftState } from '../../hooks/draftState';
import DetailSection from './DetailSection';

type ReplyEditorProps = {
  // The text shown in the editor (the AI's draft, or the reviewer's version).
  value: string;
  // The AI's original draft. null means the AI has not written one yet.
  aiDraft: string | null;
  isEdited: boolean;
  onChange: (reply: string) => void;
  onRestore: () => void;
  // Where the "write me a draft" request currently is (idle, streaming, ...).
  draftState: DraftState;
  onGenerate: () => void;
  onStop: () => void;
  // True once the issue has been approved or rejected: the text is shown, not editable.
  readOnly: boolean;
};

const BUTTON_FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600';

/*
 * The reply that will be posted on GitHub if the reviewer approves.
 *
 * This is a CONTROLLED text area: React owns the text (`value`) and every key
 * press goes through `onChange`. The edit therefore lives in our store, which is
 * why it survives switching to another issue and back.
 *
 * The AI can also write the text for us. While it streams in, the text area is
 * read-only (typing into text that is being replaced would be chaos), and the
 * reviewer can press Stop at any time.
 */
export default function ReplyEditor({
  value,
  aiDraft,
  isEdited,
  onChange,
  onRestore,
  draftState,
  onGenerate,
  onStop,
  readOnly,
}: ReplyEditorProps) {
  const textareaId = useId();
  const helpId = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const isStreaming = draftState.status === 'streaming';

  // Keep the newest words in view while the draft grows, like a chat window.
  // Setting scrollTop to scrollHeight scrolls the text area to its very bottom.
  useEffect(() => {
    const textarea = textareaRef.current;
    if (isStreaming && textarea !== null) {
      textarea.scrollTop = textarea.scrollHeight;
    }
  }, [value, isStreaming]);

  let helpText: string;
  if (readOnly) {
    helpText = 'This issue has already been reviewed, so the reply can no longer be changed.';
  } else if (aiDraft === null) {
    helpText = 'No draft yet. Generate one with the AI, or write your own.';
  } else {
    helpText = 'Edit the draft as needed. It is posted exactly as written when you approve.';
  }

  // The wording of the main button depends on where the request is.
  let generateLabel = 'Generate draft';
  if (draftState.status === 'error') {
    generateLabel = 'Try again';
  } else if (draftState.status === 'done' || draftState.status === 'cancelled') {
    generateLabel = 'Regenerate';
  }

  // What to announce. It is a live region, so a screen reader speaks it when it
  // changes. We announce only the milestones (started, finished, stopped), never
  // each word, which would be unbearable to listen to.
  let statusText = '';
  if (draftState.status === 'streaming') {
    statusText = value === '' ? 'Thinking…' : 'Writing the draft…';
  } else if (draftState.status === 'done') {
    statusText = 'Draft ready. Read it before you approve.';
  } else if (draftState.status === 'cancelled') {
    statusText = 'Stopped. The text received so far was kept.';
  }

  return (
    <DetailSection title="Draft reply">
      {!readOnly && (
        <div className="mb-2 flex items-center gap-3">
          {isStreaming ? (
            <button
              type="button"
              onClick={onStop}
              className={`rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 ${BUTTON_FOCUS}`}
            >
              Stop
            </button>
          ) : (
            <button
              type="button"
              onClick={onGenerate}
              className={`rounded-md bg-sky-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-800 ${BUTTON_FOCUS}`}
            >
              {generateLabel}
            </button>
          )}
          <p role="status" className="text-sm text-slate-600">
            {statusText}
          </p>
        </div>
      )}

      {/* role="alert" interrupts a screen reader right away, which is right for
          a failure the reviewer must notice. */}
      {draftState.status === 'error' && (
        <p role="alert" className="mb-2 rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-900">
          Could not write the draft: {draftState.message} Your previous text was kept.
        </p>
      )}

      <label htmlFor={textareaId} className="sr-only">
        Reply to post on GitHub
      </label>
      <textarea
        ref={textareaRef}
        id={textareaId}
        aria-describedby={helpId}
        aria-busy={isStreaming}
        value={value}
        readOnly={readOnly || isStreaming}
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

        {isEdited && !readOnly && !isStreaming && (
          <button
            type="button"
            onClick={onRestore}
            className={`shrink-0 rounded text-sm font-medium text-sky-700 underline hover:text-sky-900 ${BUTTON_FOCUS}`}
          >
            {aiDraft === null ? 'Clear reply' : 'Restore AI draft'}
          </button>
        )}
      </div>
    </DetailSection>
  );
}
