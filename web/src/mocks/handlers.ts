import { delay, http, HttpResponse } from 'msw';
import { API_BASE_URL } from '../api/config';
import { reviewDecisionSchema } from '../domain/issue';
import {
  applyReview,
  findIssue,
  hasFailedDraftBefore,
  hasFailedReviewBefore,
  listIssues,
  markDraftFailed,
  markReviewFailed,
} from './db';
import { chooseFailure, createDraftStream } from './draftStream';

/*
 * The mock backend's endpoints. Each handler plays the part the Go server will
 * play later, following docs/API.md exactly.
 */

// Real networks are not instant. A short delay makes loading states visible
// while we build the UI, and keeps us honest about handling them.
const NETWORK_DELAY_MS = 400;

// Which review requests the mock refuses. Exported so tests can use the same rule.
export function shouldFailReview(issueNumber: number): boolean {
  return issueNumber % 11 === 0 && !hasFailedReviewBefore(issueNumber);
}

function errorResponse(message: string, status: number) {
  return HttpResponse.json({ error: message }, { status });
}

export const handlers = [
  // GET /api/issues
  http.get(`${API_BASE_URL}/issues`, async () => {
    await delay(NETWORK_DELAY_MS);
    return HttpResponse.json(listIssues());
  }),

  // PUT /api/issues/:number/review
  http.put(`${API_BASE_URL}/issues/:number/review`, async ({ params, request }) => {
    await delay(NETWORK_DELAY_MS);

    // Path parameters arrive as strings, so convert and check the number.
    const rawNumber = params['number'];
    const issueNumber = typeof rawNumber === 'string' ? Number(rawNumber) : Number.NaN;
    if (!Number.isInteger(issueNumber) || issueNumber < 1) {
      return errorResponse('The issue number in the URL is not valid.', 400);
    }

    // A real server must not trust what it receives, so the mock validates the
    // body with the same schema the dashboard uses before sending.
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse('The request body is not valid JSON.', 400);
    }

    const parsed = reviewDecisionSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse('The request body does not match the review decision contract.', 400);
    }

    if (findIssue(issueNumber) === undefined) {
      return errorResponse(`There is no issue with number ${issueNumber}.`, 404);
    }

    // For issues whose number is divisible by 11, the FIRST attempt fails with a
    // server error, so the dashboard's rollback can be seen. A retry succeeds.
    if (shouldFailReview(issueNumber)) {
      markReviewFailed(issueNumber);
      return errorResponse('The database is temporarily unavailable.', 500);
    }

    const updated = applyReview(issueNumber, parsed.data);
    if (updated === undefined) {
      return errorResponse(`There is no issue with number ${issueNumber}.`, 404);
    }

    return HttpResponse.json(updated);
  }),

  // POST /api/issues/:number/draft
  // Answers with a stream of server-sent events instead of one JSON document.
  http.post(`${API_BASE_URL}/issues/:number/draft`, async ({ params }) => {
    const rawNumber = params['number'];
    const issueNumber = typeof rawNumber === 'string' ? Number(rawNumber) : Number.NaN;
    if (!Number.isInteger(issueNumber) || issueNumber < 1) {
      return errorResponse('The issue number in the URL is not valid.', 400);
    }

    const issue = findIssue(issueNumber);
    if (issue === undefined) {
      return errorResponse(`There is no issue with number ${issueNumber}.`, 404);
    }

    const failure = chooseFailure(issueNumber, hasFailedDraftBefore(issueNumber));
    if (failure !== null) {
      markDraftFailed(issueNumber);
    }

    // The response is returned as soon as the stream EXISTS; its body fills in
    // over time. That is the whole idea of streaming.
    return new HttpResponse(createDraftStream(issue, failure), {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
      },
    });
  }),
];
