/*
 * Hand-written example payloads, used by the "contract check" panel to show
 * runtime validation working. They are typed as `unknown` on purpose: that is
 * what data arriving from a network looks like to the compiler.
 *
 * Milestone 3 replaces these with a full mock backend.
 */

// A payload that follows the contract.
export const validSamplePayload: unknown = {
  number: 142,
  title: 'App crashes when saving an empty form',
  body: 'Clicking Save with no fields filled in throws an unhandled exception.',
  author: 'octocat',
  createdAt: '2026-12-01T09:30:00Z',
  status: 'pending',
  classification: {
    label: 'bug',
    confidence: 0.93,
    reason: 'Describes a crash with clear steps to reproduce.',
  },
  duplicates: [{ number: 97, title: 'Crash on empty form submit', similarity: 0.88 }],
  reply: null,
};

// A payload that breaks the contract in three ways: an unknown label, a
// confidence above 1, and a missing title.
export const invalidSamplePayload: unknown = {
  number: 143,
  body: 'Would be nice to have dark mode.',
  author: 'octocat',
  createdAt: '2026-12-01T10:00:00Z',
  status: 'pending',
  classification: {
    label: 'docs',
    confidence: 1.7,
    reason: 'Sounds like a documentation request.',
  },
  duplicates: [],
  reply: null,
};
