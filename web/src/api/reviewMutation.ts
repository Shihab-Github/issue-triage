import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { Issue, ReviewDecision } from '../domain/issue';
import { replaceIssue, applyDecision } from '../lib/reviewCache';
import { useEditsStore } from '../store/editsStore';
import { useReviewFailureStore } from '../store/reviewFailureStore';
import { submitReview } from './client';
import { describeError } from './describeError';
import { issuesQueryKey } from './queries';

/*
 * Sending a human decision to the server, with an OPTIMISTIC update.
 *
 * A "mutation" is TanStack Query's word for a request that CHANGES something on
 * the server (as opposed to a "query", which only reads). It gives us four
 * moments to hook into, and we use each one:
 *
 *   onMutate   runs immediately, before the request is sent
 *              -> update the screen as if the server had already said yes
 *   onError    the server said no (or was unreachable)
 *              -> undo exactly that one change, and tell the reviewer
 *   onSuccess  the server said yes and returned the real, updated issue
 *              -> store the server's version, forget the reviewer's edits
 *   onSettled  runs after either outcome
 *              -> re-fetch the list so the screen matches the server again
 */

export const reviewMutationKey = ['review'] as const;

export type ReviewVariables = {
  issueNumber: number;
  decision: ReviewDecision;
};

// Whatever onMutate returns is handed to onError. We use it to remember what
// the issue looked like before our optimistic change.
type ReviewContext = {
  previousIssue: Issue | undefined;
};

function updateCachedIssues(queryClient: QueryClient, update: (issues: Issue[]) => Issue[]): void {
  queryClient.setQueryData<Issue[]>(issuesQueryKey, (issues) => {
    if (issues === undefined) {
      return issues;
    }
    return update(issues);
  });
}

// The options are built by a plain function (not inside a hook) so they can also
// be used and tested without React.
export function reviewMutationOptions(queryClient: QueryClient) {
  return {
    mutationKey: reviewMutationKey,

    mutationFn: ({ issueNumber, decision }: ReviewVariables) => {
      return submitReview(issueNumber, decision);
    },

    onMutate: async ({ issueNumber, decision }: ReviewVariables): Promise<ReviewContext> => {
      // A list refresh might be in flight right now. If it landed AFTER our
      // optimistic change, it would overwrite the change with older server data
      // and the issue would flicker back. Cancelling it prevents that.
      await queryClient.cancelQueries({ queryKey: issuesQueryKey });

      const cachedIssues = queryClient.getQueryData<Issue[]>(issuesQueryKey);
      const previousIssue = cachedIssues?.find((issue) => issue.number === issueNumber);

      if (previousIssue !== undefined) {
        updateCachedIssues(queryClient, (issues) =>
          replaceIssue(issues, applyDecision(previousIssue, decision)),
        );
      }

      return { previousIssue };
    },

    onError: (
      error: Error,
      { issueNumber, decision }: ReviewVariables,
      context: ReviewContext | undefined,
    ) => {
      // Roll back only the issue that failed (see replaceIssue for why).
      const previousIssue = context?.previousIssue;
      if (previousIssue !== undefined) {
        updateCachedIssues(queryClient, (issues) => replaceIssue(issues, previousIssue));
      }

      // The reviewer has probably moved on, so the failure goes into a store that
      // an always-visible banner reads. `getState()` reads a Zustand store from
      // outside React.
      useReviewFailureStore.getState().addFailure({
        issueNumber,
        decision,
        message: describeError(error),
      });
    },

    onSuccess: (savedIssue: Issue, { issueNumber }: ReviewVariables) => {
      // The server's version is the truth. It replaces our prediction.
      updateCachedIssues(queryClient, (issues) => replaceIssue(issues, savedIssue));

      // The decision is final, so the reviewer's draft edits have done their job.
      useEditsStore.getState().discardEdits(issueNumber);
      // If an earlier attempt for this issue had failed, that message is stale.
      useReviewFailureStore.getState().dismissFailuresForIssue(issueNumber);
    },

    onSettled: () => {
      // Refresh from the server, but only when this is the LAST decision still in
      // flight. With two in flight, refreshing after the first would bring back
      // the server's data from before the second one, undoing its optimistic
      // change until it finishes. `=== 1` means "only me".
      if (queryClient.isMutating({ mutationKey: reviewMutationKey }) === 1) {
        void queryClient.invalidateQueries({ queryKey: issuesQueryKey });
      }
    },
  };
}

export function useReviewMutation() {
  const queryClient = useQueryClient();
  return useMutation(reviewMutationOptions(queryClient));
}
