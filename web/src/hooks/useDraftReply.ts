import { useCallback, useEffect, useReducer, useRef } from 'react';
import { describeError } from '../api/describeError';
import { streamDraft } from '../api/draft';
import { useEditsStore } from '../store/editsStore';
import { draftReducer, INITIAL_DRAFT_STATE, type DraftState } from './draftState';

type UseDraftReply = {
  state: DraftState;
  // Starts a new draft. `previousReply` is the text currently in the editor: it
  // is put back if the draft fails, so a failure never destroys the reviewer's work.
  start: (previousReply: string) => void;
  // Stops the draft and keeps the text received so far.
  cancel: () => void;
  // Stops the draft and forgets it ever ran (used when the text is thrown away).
  reset: () => void;
};

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

/*
 * Streams an AI draft for one issue into the reply editor.
 *
 * The text goes straight into the edits store as it arrives. That is what makes
 * it appear in the text area, and it is also why a finished draft is
 * immediately editable like any other reply.
 *
 * Cancellation uses an AbortController. The ref holds the controller of the
 * request that is currently running (or null). A ref, not state, because
 * changing it must not re-render anything.
 */
export function useDraftReply(issueNumber: number): UseDraftReply {
  const [state, dispatch] = useReducer(draftReducer, INITIAL_DRAFT_STATE);
  const controllerRef = useRef<AbortController | null>(null);
  const setReply = useEditsStore((store) => store.setReply);

  const start = useCallback(
    (previousReply: string) => {
      // If a draft is already streaming, stop it before starting the next one.
      controllerRef.current?.abort();

      const controller = new AbortController();
      controllerRef.current = controller;

      dispatch({ type: 'started' });
      setReply(issueNumber, '');

      let received = '';

      void (async () => {
        try {
          await streamDraft(issueNumber, {
            signal: controller.signal,
            onDelta: (text) => {
              received += text;
              setReply(issueNumber, received);
            },
          });
          // Ignore the result if this request was replaced or cancelled.
          if (controllerRef.current === controller) {
            dispatch({ type: 'finished' });
          }
        } catch (error) {
          // A cancelled request is not a failure. The code that cancelled it
          // already decided what to show.
          if (isAbortError(error) || controllerRef.current !== controller) {
            return;
          }
          // Half a sentence from a failed stream is not a draft, so the
          // reviewer's previous text comes back.
          setReply(issueNumber, previousReply);
          dispatch({ type: 'failed', message: describeError(error) });
        }
      })();
    },
    [issueNumber, setReply],
  );

  const cancel = useCallback(() => {
    controllerRef.current?.abort();
    dispatch({ type: 'cancelled' });
  }, []);

  const reset = useCallback(() => {
    controllerRef.current?.abort();
    dispatch({ type: 'reset' });
  }, []);

  // When the pane switches to another issue, this component unmounts (it has a
  // `key` per issue). Aborting here closes the connection instead of leaving a
  // stream running for an issue nobody is looking at.
  useEffect(() => {
    return () => {
      controllerRef.current?.abort();
    };
  }, []);

  return { state, start, cancel, reset };
}
