import { z } from 'zod';

/*
 * The domain model: the shapes of the data that flow between the Go backend
 * and this dashboard.
 *
 * Each shape is written ONCE, as a Zod schema. From that single definition we
 * get two things:
 *   1. a runtime validator, used to check data arriving from the network;
 *   2. a TypeScript type, derived with z.infer, so the compiler and the
 *      validator can never disagree.
 *
 * Field names and meanings follow the Go types in internal/triage/types.go
 * (Label, Classification). Fields the Go code does not have yet are listed in
 * docs/API.md under "What the backend still needs to add".
 */

// ---------------------------------------------------------------------------
// Labels
// ---------------------------------------------------------------------------

// The labels the model is allowed to assign. These match the Label constants
// in Go: bug, feature, question. `as const` keeps the exact string values
// instead of widening them to plain `string`.
export const LABELS = ['bug', 'feature', 'question'] as const;

export const labelSchema = z.enum(LABELS);
export type Label = z.infer<typeof labelSchema>;

// ---------------------------------------------------------------------------
// Classification: the model's answer for one issue
// ---------------------------------------------------------------------------

export const classificationSchema = z.object({
  label: labelSchema,
  // How sure the model says it is, from 0 (not at all) to 1 (certain).
  confidence: z.number().min(0).max(1),
  // The model's own explanation. We show it so a reviewer can judge the label.
  reason: z.string(),
});
export type Classification = z.infer<typeof classificationSchema>;

// ---------------------------------------------------------------------------
// Duplicate candidates: earlier issues that look like this one
// ---------------------------------------------------------------------------

export const duplicateCandidateSchema = z.object({
  // The GitHub issue number of the possible original.
  number: z.number().int().positive(),
  title: z.string(),
  // How similar the two issues are, from 0 (unrelated) to 1 (identical).
  similarity: z.number().min(0).max(1),
});
export type DuplicateCandidate = z.infer<typeof duplicateCandidateSchema>;

// ---------------------------------------------------------------------------
// Review status: where an issue is in the human review process
// ---------------------------------------------------------------------------

export const REVIEW_STATUSES = ['pending', 'approved', 'rejected'] as const;

export const reviewStatusSchema = z.enum(REVIEW_STATUSES);
export type ReviewStatus = z.infer<typeof reviewStatusSchema>;

// ---------------------------------------------------------------------------
// Issue: one GitHub issue plus everything the AI worked out about it
// ---------------------------------------------------------------------------

export const issueSchema = z.object({
  // The GitHub issue number. It identifies the issue everywhere in the API.
  number: z.number().int().positive(),
  title: z.string().min(1),
  body: z.string(),
  author: z.string().min(1),
  // An ISO 8601 timestamp such as "2026-12-01T09:30:00Z". `offset: true` also
  // accepts "+01:00" style offsets, which Go's time.Time can produce.
  createdAt: z.iso.datetime({ offset: true }),
  status: reviewStatusSchema,
  classification: classificationSchema,
  duplicates: z.array(duplicateCandidateSchema),
  // The AI's drafted reply, or null if none has been generated yet.
  reply: z.string().nullable(),
});
export type Issue = z.infer<typeof issueSchema>;

export const issueListSchema = z.array(issueSchema);

// ---------------------------------------------------------------------------
// Review decision: what the dashboard sends back when a human decides
// ---------------------------------------------------------------------------

export const reviewDecisionSchema = z.object({
  // A decision is either approve or reject. "pending" is not a decision.
  status: z.enum(['approved', 'rejected']),
  // The label after the human's check. It may differ from the AI's label.
  label: labelSchema,
  // The reply after the human's edits, or null to send no reply.
  reply: z.string().nullable(),
});
export type ReviewDecision = z.infer<typeof reviewDecisionSchema>;
