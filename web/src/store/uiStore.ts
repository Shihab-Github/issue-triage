import { create } from 'zustand';
import { INITIAL_FILTERS, NO_FILTERS, type IssueFilters } from '../lib/filterIssues';

/*
 * UI state: things that exist only in the browser and describe what the user is
 * looking at right now (which issue is selected, which filters are on).
 *
 * Server state (the issues themselves) is NOT kept here. It belongs to
 * TanStack Query, which knows how to fetch, cache and refresh it.
 */

type UiState = {
  selectedIssueNumber: number | null;
  filters: IssueFilters;
  // Whether the keyboard-shortcuts dialog is open.
  isHelpOpen: boolean;
  selectIssue: (issueNumber: number | null) => void;
  updateFilters: (changes: Partial<IssueFilters>) => void;
  clearFilters: () => void;
  setHelpOpen: (isOpen: boolean) => void;
};

export const useUiStore = create<UiState>()((set) => ({
  selectedIssueNumber: null,
  filters: INITIAL_FILTERS,
  isHelpOpen: false,

  selectIssue: (issueNumber) => {
    set({ selectedIssueNumber: issueNumber });
  },

  // Merges the changes into the current filters. `set` receives a function
  // when the new value depends on the old one.
  updateFilters: (changes) => {
    set((state) => ({ filters: { ...state.filters, ...changes } }));
  },

  clearFilters: () => {
    set({ filters: NO_FILTERS });
  },

  setHelpOpen: (isOpen) => {
    set({ isHelpOpen: isOpen });
  },
}));
