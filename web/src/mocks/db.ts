import type { Issue, ReviewDecision } from '../domain/issue';
import { generateIssues } from './generateIssues';

/*
 * A tiny in-memory "database" for the mock backend.
 *
 * Data lives in a plain variable, so it is rebuilt from the seed every time the
 * page reloads. That is on purpose: a reload gives you a fresh, predictable
 * queue to work with.
 */

const SEED = 20261218;
const ISSUE_COUNT = 250;

let issues: Issue[] = generateIssues(ISSUE_COUNT, SEED);

export function listIssues(): Issue[] {
  return issues;
}

// Applies a human review decision and returns the updated issue, or
// undefined when no issue has that number.
export function applyReview(issueNumber: number, decision: ReviewDecision): Issue | undefined {
  const existing = issues.find((issue) => issue.number === issueNumber);
  if (existing === undefined) {
    return undefined;
  }

  const updated: Issue = {
    ...existing,
    status: decision.status,
    reply: decision.reply,
    // The final label is the one the human chose. Confidence and reason stay as
    // the AI reported them.
    classification: { ...existing.classification, label: decision.label },
  };

  // Replace the old issue with the updated one without mutating the old array.
  issues = issues.map((issue) => (issue.number === issueNumber ? updated : issue));
  return updated;
}

// Remembers which issues already had a failed draft attempt, so the mock fails
// each one only once and a retry can succeed.
const issuesWithFailedDraft = new Set<number>();

export function findIssue(issueNumber: number): Issue | undefined {
  return issues.find((issue) => issue.number === issueNumber);
}

export function hasFailedDraftBefore(issueNumber: number): boolean {
  return issuesWithFailedDraft.has(issueNumber);
}

export function markDraftFailed(issueNumber: number): void {
  issuesWithFailedDraft.add(issueNumber);
}

// Same idea for review decisions: remember which issues already had a failed
// attempt, so a retry can succeed.
const issuesWithFailedReview = new Set<number>();

export function hasFailedReviewBefore(issueNumber: number): boolean {
  return issuesWithFailedReview.has(issueNumber);
}

export function markReviewFailed(issueNumber: number): void {
  issuesWithFailedReview.add(issueNumber);
}
