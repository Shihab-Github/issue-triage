/*
 * The life of one "write me a draft" request, as a state machine.
 *
 * Why not just a boolean `isLoading`? Because a streaming request has more than
 * two situations, and each needs different screen text and different buttons:
 *
 *   idle       nothing requested yet          -> "Generate draft"
 *   streaming  text is arriving               -> "Stop"
 *   done       finished successfully          -> "Regenerate"
 *   cancelled  the reviewer pressed Stop      -> "Regenerate"
 *   error      it failed                      -> message and "Try again"
 *
 * A union type makes impossible combinations impossible: an `error` state always
 * has a message, and no state can be "streaming and failed" at once.
 */
export type DraftState =
  | { status: 'idle' }
  | { status: 'streaming' }
  | { status: 'done' }
  | { status: 'cancelled' }
  | { status: 'error'; message: string };

export type DraftAction =
  | { type: 'started' }
  | { type: 'finished' }
  | { type: 'cancelled' }
  | { type: 'failed'; message: string }
  // Back to the beginning: the reviewer threw the text away, so a message about
  // the old request ("Draft ready", "Stopped") would now be untrue.
  | { type: 'reset' };

export const INITIAL_DRAFT_STATE: DraftState = { status: 'idle' };

/*
 * A reducer is a pure function: (current state, action) -> next state.
 *
 * It also protects us from RACES. Suppose the reviewer presses Stop at the same
 * moment the last event arrives. Both "cancelled" and "finished" are dispatched,
 * in some order. Only a request that is still streaming may finish, fail or be
 * cancelled, so whichever arrives second is ignored and the screen never flips
 * from "stopped" back to "done".
 */
export function draftReducer(state: DraftState, action: DraftAction): DraftState {
  if (action.type === 'started') {
    // A new request may begin from any state (Regenerate, Try again).
    return { status: 'streaming' };
  }
  if (action.type === 'reset') {
    return INITIAL_DRAFT_STATE;
  }

  if (state.status !== 'streaming') {
    return state;
  }

  if (action.type === 'finished') {
    return { status: 'done' };
  }
  if (action.type === 'cancelled') {
    return { status: 'cancelled' };
  }
  return { status: 'error', message: action.message };
}
