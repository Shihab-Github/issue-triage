import { isLowConfidence } from '../domain/confidence';
import type { Issue, Label, ReviewStatus } from '../domain/issue';

/*
 * Pure functions that decide which issues the queue shows.
 *
 * "Pure" means: the result depends only on the arguments, and nothing outside
 * is read or changed. That makes them easy to reason about and to test, and it
 * keeps this logic out of the React components.
 */

export type StatusFilter = 'all' | ReviewStatus;
export type LabelFilter = 'all' | Label;

export type IssueFilters = {
  status: StatusFilter;
  label: LabelFilter;
  lowConfidenceOnly: boolean;
  searchText: string;
};

// What the queue shows when the app first opens: the work that still needs a
// human decision.
export const INITIAL_FILTERS: IssueFilters = {
  status: 'pending',
  label: 'all',
  lowConfidenceOnly: false,
  searchText: '',
};

// "Clear filters" shows everything.
export const NO_FILTERS: IssueFilters = {
  status: 'all',
  label: 'all',
  lowConfidenceOnly: false,
  searchText: '',
};

export function hasActiveFilters(filters: IssueFilters): boolean {
  return (
    filters.status !== 'all' ||
    filters.label !== 'all' ||
    filters.lowConfidenceOnly ||
    filters.searchText.trim() !== ''
  );
}

// Every word the user typed must appear somewhere in the issue (title, body,
// author or "#number"). Case is ignored.
function matchesSearch(issue: Issue, searchWords: readonly string[]): boolean {
  if (searchWords.length === 0) {
    return true;
  }
  const haystack = `#${issue.number} ${issue.title} ${issue.body} ${issue.author}`.toLowerCase();
  return searchWords.every((word) => haystack.includes(word));
}

export function filterIssues(issues: readonly Issue[], filters: IssueFilters): Issue[] {
  const searchWords = filters.searchText
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== '');

  return issues.filter((issue) => {
    if (filters.status !== 'all' && issue.status !== filters.status) {
      return false;
    }
    if (filters.label !== 'all' && issue.classification.label !== filters.label) {
      return false;
    }
    if (filters.lowConfidenceOnly && !isLowConfidence(issue.classification.confidence)) {
      return false;
    }
    return matchesSearch(issue, searchWords);
  });
}

// How many issues each status tab would show, ignoring the other filters.
export function countByStatus(issues: readonly Issue[]): Record<StatusFilter, number> {
  const counts: Record<StatusFilter, number> = {
    all: issues.length,
    pending: 0,
    approved: 0,
    rejected: 0,
  };
  for (const issue of issues) {
    counts[issue.status] += 1;
  }
  return counts;
}
