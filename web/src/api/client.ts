import type { z } from 'zod';
import {
  issueListSchema,
  issueSchema,
  reviewDecisionSchema,
  type Issue,
  type ReviewDecision,
} from '../domain/issue';
import { ApiError, ContractError } from './errors';

/*
 * The only file that talks to the backend over HTTP.
 *
 * Every response is checked against a Zod schema before the rest of the app
 * sees it. That check is the "trust boundary": data outside it (the network)
 * is untrusted, data inside it (the app) has a known, typed shape.
 */

// Where the API lives. In development with the mock backend this is "/api" on
// the same origin. Set VITE_API_BASE_URL (see .env.example) to point somewhere
// else, for example a deployed backend.
const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? '/api';

async function requestJson<TSchema extends z.ZodType>(
  path: string,
  schema: TSchema,
  init: RequestInit = {},
): Promise<z.infer<TSchema>> {
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  } catch (error) {
    // A cancelled request is not a failure. Let the caller see it unchanged.
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error;
    }
    // fetch only rejects when the network itself fails (offline, DNS, CORS).
    throw new ApiError('Could not reach the server.', 0);
  }

  if (!response.ok) {
    throw new ApiError(
      `The server answered ${response.status} ${response.statusText}.`.trim(),
      response.status,
    );
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ApiError('The server did not return valid JSON.', response.status);
  }

  // safeParse returns { success, data } or { success, error } instead of
  // throwing, so we decide how to report a mismatch.
  const result = schema.safeParse(payload);
  if (!result.success) {
    throw new ContractError(path, result.error);
  }

  return result.data;
}

// GET /api/issues: every issue in the review queue.
export function fetchIssues(signal?: AbortSignal): Promise<Issue[]> {
  const init: RequestInit = signal === undefined ? {} : { signal };
  return requestJson('/issues', issueListSchema, init);
}

// PUT /api/issues/{number}/review: record the human's decision. Returns the
// updated issue.
export function submitReview(
  issueNumber: number,
  decision: ReviewDecision,
  signal?: AbortSignal,
): Promise<Issue> {
  // Check our own outgoing data too, so a bug here is caught before it is sent.
  const validDecision = reviewDecisionSchema.parse(decision);

  const init: RequestInit = {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(validDecision),
  };
  if (signal !== undefined) {
    init.signal = signal;
  }

  return requestJson(`/issues/${issueNumber}/review`, issueSchema, init);
}
