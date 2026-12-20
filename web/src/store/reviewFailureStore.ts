import { create } from 'zustand';
import type { ReviewDecision } from '../domain/issue';

/*
 * Decisions the server refused (or could not be reached for).
 *
 * With optimistic updates the reviewer has already moved on to the next issue
 * when a failure arrives. So the failure cannot be shown inside the issue's own
 * pane: nobody is looking at it any more. It must be a message that stays until
 * the reviewer acts on it, and it must keep the whole decision so "Try again"
 * can send exactly the same thing.
 */

export type ReviewFailure = {
  id: number;
  issueNumber: number;
  decision: ReviewDecision;
  message: string;
};

type ReviewFailureState = {
  failures: ReviewFailure[];
  nextId: number;
  addFailure: (failure: Omit<ReviewFailure, 'id'>) => void;
  dismissFailure: (id: number) => void;
  // Used when a retry succeeds: any older failure for that issue is obsolete.
  dismissFailuresForIssue: (issueNumber: number) => void;
};

export const useReviewFailureStore = create<ReviewFailureState>()((set) => ({
  failures: [],
  nextId: 1,

  addFailure: (failure) => {
    set((state) => ({
      failures: [...state.failures, { ...failure, id: state.nextId }],
      nextId: state.nextId + 1,
    }));
  },

  dismissFailure: (id) => {
    set((state) => ({ failures: state.failures.filter((failure) => failure.id !== id) }));
  },

  dismissFailuresForIssue: (issueNumber) => {
    set((state) => ({
      failures: state.failures.filter((failure) => failure.issueNumber !== issueNumber),
    }));
  },
}));
