import { useIsMutating } from '@tanstack/react-query';
import { reviewMutationKey } from '../api/reviewMutation';

/*
 * "Saving…" while any decision is still travelling to the server.
 *
 * Optimistic updates make the screen look finished at once, so we show quietly
 * that something is still happening in the background. `useIsMutating` counts the
 * mutations in flight, across the whole app.
 *
 * The element is always present (a live region must exist BEFORE its text
 * changes, or screen readers miss the change) and keeps its width, so the header
 * does not jump when the text appears.
 */
export default function SavingIndicator() {
  const inFlight = useIsMutating({ mutationKey: reviewMutationKey });

  let text = '';
  if (inFlight === 1) {
    text = 'Saving…';
  } else if (inFlight > 1) {
    text = `Saving ${inFlight} decisions…`;
  }

  return (
    <p role="status" className="min-w-36 text-sm text-slate-500">
      {text}
    </p>
  );
}
