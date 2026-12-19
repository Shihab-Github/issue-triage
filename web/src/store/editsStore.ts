import { create } from 'zustand';
import type { Label } from '../domain/issue';
import type { IssueEdits } from '../lib/reviewEdits';

/*
 * The reviewer's unsaved edits, for every issue they have touched.
 *
 * Why a store and not state inside the detail pane? A reviewer who edits a reply,
 * jumps to another issue to compare, and comes back expects their text to still
 * be there. Component state would be lost the moment the pane switches issues.
 *
 * Why a second store next to uiStore? uiStore describes WHAT THE USER IS LOOKING
 * AT (filters, selection). This one holds WORK IN PROGRESS that Milestone 7 will
 * send to the server. Different lifetimes, different reasons to change.
 *
 * Edits are keyed by issue number: `editsByIssue[101]` holds the edits for
 * issue #101.
 */

type EditsState = {
  editsByIssue: Record<number, IssueEdits>;
  setLabel: (issueNumber: number, label: Label) => void;
  setReply: (issueNumber: number, reply: string) => void;
  // Forgets all edits for one issue, which brings back the AI's proposal.
  discardEdits: (issueNumber: number) => void;
  discardReplyEdit: (issueNumber: number) => void;
};

export const useEditsStore = create<EditsState>()((set) => ({
  editsByIssue: {},

  setLabel: (issueNumber, label) => {
    set((state) => {
      const existingEdits = state.editsByIssue[issueNumber] ?? {};
      // Zustand state must be replaced, never changed in place, so we build
      // new objects instead of assigning into the old ones.
      return {
        editsByIssue: {
          ...state.editsByIssue,
          [issueNumber]: { ...existingEdits, label },
        },
      };
    });
  },

  setReply: (issueNumber, reply) => {
    set((state) => {
      const existingEdits = state.editsByIssue[issueNumber] ?? {};
      return {
        editsByIssue: {
          ...state.editsByIssue,
          [issueNumber]: { ...existingEdits, reply },
        },
      };
    });
  },

  discardEdits: (issueNumber) => {
    set((state) => {
      const remainingEdits = { ...state.editsByIssue };
      delete remainingEdits[issueNumber];
      return { editsByIssue: remainingEdits };
    });
  },

  discardReplyEdit: (issueNumber) => {
    set((state) => {
      const existingEdits = state.editsByIssue[issueNumber];
      if (existingEdits === undefined) {
        return state;
      }
      // Keep the label edit (if any); only forget the reply edit.
      const editsWithoutReply: IssueEdits = {};
      if (existingEdits.label !== undefined) {
        editsWithoutReply.label = existingEdits.label;
      }
      return {
        editsByIssue: { ...state.editsByIssue, [issueNumber]: editsWithoutReply },
      };
    });
  },
}));
