# Issue Triage Dashboard

A review inbox for AI-triaged GitHub issues. A backend uses an LLM to label
issues, flag duplicates and draft first replies. This dashboard is the human
checkpoint: the AI proposes, a maintainer decides.

> Status: work in progress, built milestone by milestone.

## Milestones

| #   | Milestone                     | Status      |
| --- | ----------------------------- | ----------- |
| 1   | Scaffold and CI               | Done        |
| 2   | Domain types and API contract | Done        |
| 3   | Mock backend                  | Done        |
| 4   | Issue queue                   | Done        |
| 5   | Detail pane                   | Done        |
| 6   | Streaming draft replies       | Done        |
| 7   | Approve and reject            | Done        |
| 8   | Keyboard workflow             | Not started |
| 9   | Accessibility and dark mode   | Not started |
| 10  | Polish and demo               | Not started |

## Tech stack

- React 19 and TypeScript (strict mode)
- Vite for development and builds
- Tailwind CSS v4 for styling
- TanStack Query for server state (fetching, caching, retries)
- Zustand for client-side state (filters, selection, the reviewer's unsaved edits, failed decisions)
- TanStack Virtual for the long issue list
- Zod for runtime validation of API data
- Mock Service Worker (MSW) for the mock backend
- oxlint and Prettier, enforced in CI

## Project structure

```
src/
  api/          API client, streaming reader, error types, query client and hooks
  components/   React components (queue/ for the list, detail/ for the review
                pane, ui/ for small pieces)
  domain/       Data shapes (Zod schemas) and business rules
  hooks/        Custom React hooks (the draft-reply stream)
  lib/          Pure helper functions (filtering, edits, date formatting)
  mocks/        Mock backend used while the real one does not exist
  store/        Client-side state (UI state and the reviewer's edits)
```

## Architecture notes

### Data flow and the trust boundary

Everything that arrives from the network is untrusted until it passes a Zod
schema. The schemas live in `src/domain/issue.ts`, and the TypeScript types are
derived from them with `z.infer`, so the validator and the compiler cannot
disagree. `src/api/client.ts` is the only file that calls `fetch`; it checks
every response and throws one of two errors from `src/api/errors.ts`:

- `ApiError`: the request failed (HTTP error status, or the network is down).
- `ContractError`: the request worked but the data does not match the contract.

The full contract, which the Go backend has to follow, is in
[`docs/API.md`](../docs/API.md).

### Two kinds of state

The app keeps two kinds of state in two different tools, on purpose:

- **Server state** (the issues) belongs to TanStack Query. It fetches, caches,
  deduplicates requests (the header and the queue share one request), cancels
  requests nobody needs any more, and retries only failures that can pass by
  themselves (no network, 5xx), never contract errors or 404s.
- **UI state** (which filters are on, which issue is selected) belongs to a small
  Zustand store. It exists only in the browser and nothing else needs to fetch
  it.

### The issue queue

- **Filtering** is done by pure functions in `src/lib/filterIssues.ts`: status,
  label, "low confidence only", and a free-text search where every word must
  match the title, body, author or `#number`. Keeping the logic out of the
  components makes it easy to reason about and to test.
- **Virtualization** (`IssueList.tsx`) renders only the rows that are on screen,
  plus a few extra, so the list stays fast however many issues there are. Rows
  expose `aria-posinset` and `aria-setsize`, so screen readers still announce
  "item 57 of 196".
- **Low confidence** (below 60%, defined once in `src/domain/confidence.ts`) is
  marked with text, not only colour, so reviewers know where to look harder.
- The search text is deferred with `useDeferredValue`, so typing stays responsive
  while the list catches up.

### The detail pane

Selecting a row shows everything the AI worked out about that issue, and lets the
reviewer overrule it:

- **Classification**: the label, the model's confidence and its own reasoning, so
  the label can be judged and not just trusted. A single-choice label picker (native
  radio buttons) lets the reviewer change it; the AI's pick stays marked.
- **Possible duplicates**: earlier issues ranked by similarity, each one a click
  away. A wrong "duplicate" verdict would close a real bug, so a human decides.
- **Draft reply**: an editable text area for the reply that will be posted.
- **Reviewed issues are read-only**: approved or rejected issues show their data
  but cannot be changed.

Design decisions worth knowing:

- **Only the reviewer's changes are stored.** The edits store (`store/editsStore.ts`)
  holds just what the human changed, e.g. `{ label: 'bug' }`. The screen shows
  "the AI's value, unless the reviewer changed it", computed by the pure helpers in
  `lib/reviewEdits.ts`. The AI's original is never overwritten, so "restore the AI
  draft" means "forget the edit", and typing a change back to the original counts as
  no change.
- **Edits survive navigation.** They live in a store, not in component state, so
  jumping to another issue and back keeps the text.
- **One issue out of the cache, no extra request.** `useIssueQuery` uses TanStack
  Query's `select` to pick one issue from the cached list. `queryOptions` shares
  the key and fetch function between hooks so they cannot drift apart.
- **`key` resets per-issue state.** The content is rendered with `key={issue.number}`,
  so switching issues builds a fresh view and the scroll position starts at the top.
- **Issue text is untrusted.** Bodies are rendered as plain text, never as HTML.

### Streaming draft replies

The AI can write a reply for the reviewer. It does not arrive as one response but
as a stream of small events (server-sent events), so the text appears word by word
while the reviewer watches, instead of a spinner followed by a wall of text. The
wire format is specified in [`docs/API.md`](../docs/API.md#the-draft-stream).

How the pieces fit:

- **`api/sse.ts`** parses the event format. Network chunks do not respect message
  boundaries (one chunk can hold half a line, or three messages), so it buffers and
  acts only on complete lines. It also handles multi-byte characters split between
  chunks and all three line-ending styles. The browser's `EventSource` cannot be
  used, because it only supports GET requests.
- **`api/draft.ts`** reads the stream with `fetch` and validates every event with
  Zod. A stream only counts as finished if the server's explicit `done` event
  arrived: a closed connection with no `done` is a failure, because from the client
  a cut-off stream and a finished one both just "end".
- **`hooks/draftState.ts`** models the request as a state machine (idle, streaming,
  done, cancelled, error). Its reducer ignores events that make no sense, which
  protects against races such as pressing Stop just as the last word arrives.
- **`hooks/useDraftReply.ts`** runs the request, writes the words into the edits
  store as they arrive, and cancels with an `AbortController`.

Behaviour decisions:

- **A failed draft never destroys the reviewer's work.** If a stream fails, the text
  that was in the editor before comes back. Half a sentence from a broken stream is
  not a draft.
- **Stop keeps what was received.** A reviewer may be happy with the first two
  paragraphs.
- **Leaving cancels.** Switching to another issue closes the connection, so no
  stream keeps running (and costing money) for an issue nobody is looking at.
- **Quiet for screen readers.** Only milestones are announced (thinking, finished,
  stopped, failed), never each word.

### Approving and rejecting

A decision is sent with a TanStack Query **mutation** (`api/reviewMutation.ts`), and
the screen is updated **optimistically**: the moment the reviewer clicks, the issue
leaves the queue, the pending count drops and the next issue opens, without waiting
for the server. The server almost always says yes, so waiting would only make the
tool feel slow. The mutation has four moments, and each one does a job:

| Moment      | What happens                                                              |
| ----------- | ------------------------------------------------------------------------- |
| `onMutate`  | Cancel any list refresh in flight, remember the issue, apply the decision |
| `onError`   | Put back exactly that one issue, and record the failure for the banner    |
| `onSuccess` | Replace the prediction with the server's issue, forget the draft edits    |
| `onSettled` | Refresh the list from the server, once, after the last decision finishes  |

Design decisions worth knowing:

- **Rollback restores one issue, not a snapshot of the list.** If #5 and then #6 are
  approved quickly and #5 fails, restoring a snapshot taken before #5 would also undo
  #6, which succeeded. Replacing only #5 cannot (`lib/reviewCache.ts`).
- **Refresh only after the last decision.** With two decisions in flight, refreshing
  after the first would bring back server data from before the second and undo its
  optimistic change. `isMutating(...) === 1` means "I am the last one".
- **A failure outlives the issue's pane.** After a click the reviewer is already on
  the next issue, so a failure cannot be shown in the issue's own view. It goes into
  a store (`store/reviewFailureStore.ts`) read by a banner that stays until the
  reviewer chooses Try again, Open or Dismiss. The failed decision is kept whole, so
  Try again sends exactly the same thing. The draft edits are kept too, until success.
- **Auto-advance** (`hooks/useReviewActions.ts`) moves to the next issue that still
  needs a decision, looking down the list first and then up. It respects the current
  filters. If nothing is left, the pane stays on the decided issue as confirmation.
- **No deciding on half a sentence.** Approve and Reject are disabled while a draft is
  still streaming.
- **Rejecting drops the reply.** A rejected issue gets no reply; the contract says so.

### Mock backend

The Go backend is not ready, so the dashboard develops against a mock that
follows the same contract. It lives in `src/mocks/` and runs entirely in the
browser:

1. `generateIssues.ts` builds 250 realistic issues from a seeded random number
   generator, so the data is identical on every run. It includes duplicates,
   wrong and low-confidence labels, and issues already reviewed.
2. `db.ts` keeps them in memory and applies review decisions. A page reload
   resets it.
3. `handlers.ts` defines the endpoints, validates requests, and returns the
   `400` and `404` errors a real server would. The draft endpoint streams its
   answer, and fails on purpose on the first attempt for some issues, so error
   handling and retry can be tried by hand: draft replies for numbers divisible by
   9 or 13, and review decisions for numbers divisible by 11 (a `500`).
4. A Service Worker (`public/mockServiceWorker.js`) intercepts the browser's
   `fetch` calls and hands them to those handlers. The app code is unaware: it
   calls the same API client either way.

The mock is started in `src/main.tsx` before the app renders. Because the app
only knows the API contract, switching to the real backend later is a
configuration change, not a code change.

### Configuration

| Variable            | Default                          | Purpose                                          |
| ------------------- | -------------------------------- | ------------------------------------------------ |
| `VITE_API_BASE_URL` | `/api`                           | Base URL of the triage API                       |
| `VITE_USE_MOCKS`    | on in development, off in builds | `true` forces the mock on, `false` forces it off |

Copy `.env.example` to `.env.local` to override a value.

## Getting started

```bash
cd web
npm install
npm run dev
```

Then open http://localhost:5173. The mock backend starts automatically in
development.

## Scripts

| Command                | What it does                            |
| ---------------------- | --------------------------------------- |
| `npm run dev`          | Start the dev server                    |
| `npm run build`        | Type-check and build for production     |
| `npm run typecheck`    | Type-check only                         |
| `npm run lint`         | Run oxlint                              |
| `npm run format`       | Format all files with Prettier          |
| `npm run format:check` | Check formatting without changing files |
