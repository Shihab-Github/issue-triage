# Issue Triage Dashboard

A review inbox for AI-triaged GitHub issues.

A backend uses an LLM to label incoming issues, flag likely duplicates and draft a
first reply. This dashboard is the human checkpoint in front of it. The principle is
simple: **the AI proposes, a maintainer decides.** Nothing the model produces reaches
GitHub until a person has looked at it, corrected it if needed, and approved it.

> **Status:** work in progress, built milestone by milestone (see the
> [roadmap](#roadmap)). The Go backend does not exist yet, so the dashboard runs
> against a mock that follows the real API contract.

## What it does

- **A fast queue** of hundreds of issues: search, filter by status, label and
  confidence, and see at a glance where the AI was unsure.
- **A review pane** that shows the AI's label, its confidence and its own reasoning,
  the issues it thinks are duplicates, and a draft reply.
- **Overrule the AI**: change the label, edit the reply, or have the AI write a
  new draft that streams in word by word (with Stop).
- **Approve or reject** with an instant response: the screen updates immediately,
  and is rolled back with a clear message if the server refuses.

## Quick start

```bash
cd web
npm install
npm run dev
```

Open http://localhost:5173. The mock backend starts by itself in development, so no
server is needed.

## Things to try

The mock data is generated from a fixed seed, so these issue numbers always behave the
same way. A page reload resets everything.

| Try this                                          | What you will see                                                                   |
| ------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Open **#350** and click **Approve**               | The count drops at once, the issue leaves the queue and the next one opens          |
| Type `vim` in the search box                      | The queue narrows to the matching issues                                            |
| Tick **Low confidence only**                      | Only issues the AI was unsure about, tagged with the words "low confidence"         |
| Open **#350** and click **Generate draft**        | A short pause, then the reply types itself in. **Stop** keeps what has arrived      |
| Type a reply in **#342**, then **Generate**       | The server fails mid-stream. Your own text comes back, and **Try again** works      |
| Generate a draft for **#195**                     | The connection drops with no warning, and is reported as a failure                  |
| Open **#341**, type a reply and click **Approve** | It looks done, then rolls back with a banner. **Try again** sends the same decision |
| Approve two issues in quick succession            | The header shows "Saving 2 decisions…"                                              |

## Tech stack

| Tool                      | Used for                                                                |
| ------------------------- | ----------------------------------------------------------------------- |
| React 19, TypeScript      | The UI. Strict mode, plus `noUncheckedIndexedAccess`                    |
| Vite                      | Dev server and production build                                         |
| Tailwind CSS v4           | Styling                                                                 |
| TanStack Query            | Server state: fetching, caching, retries, mutations, optimistic updates |
| Zustand                   | Client-side state: filters, selection, unsaved edits, failed decisions  |
| TanStack Virtual          | Rendering only the visible rows of the long queue                       |
| Zod                       | Runtime validation of everything that arrives from the network          |
| Mock Service Worker (MSW) | A mock backend running inside the browser                               |
| oxlint, Prettier          | Linting and formatting, enforced in CI                                  |

## How it fits together

```
 React components
      │   read state, call actions
      ▼
 hooks ─────────────► Zustand stores        (filters, selection, edits, failures)
      │
      ▼
 TanStack Query ────► cache of issues       (the one copy of server data)
      │
      ▼
 api/client.ts ─────► Zod schemas           (nothing unchecked gets past here)
      │
      ▼
 fetch ──► Service Worker (MSW mock)   or   the Go backend, later
```

Components never call `fetch` and never see unvalidated data. Business rules live in
plain functions (`lib/`, `domain/`) that do not depend on React.

## Design notes

### Data and the trust boundary

Everything that arrives from the network is untrusted until it passes a Zod schema.
The schemas are in `src/domain/issue.ts`, and the TypeScript types are derived from
them with `z.infer`, so the validator and the compiler cannot disagree.
`src/api/client.ts` is the only file that calls `fetch`, and it fails in three
distinguishable ways (`src/api/errors.ts`):

- `ApiError`: the request failed (an HTTP error status, or the network is down).
- `ContractError`: the request worked but the data does not match the contract.
- `StreamError`: a stream started fine and then broke.

The contract, which the Go backend has to follow, is in [`docs/API.md`](../docs/API.md).

### State: who owns what

State is split by where it comes from, and each kind has one owner:

| Kind of state                     | Owner                      | Why                                                       |
| --------------------------------- | -------------------------- | --------------------------------------------------------- |
| The issues (a copy of the server) | TanStack Query             | It can go stale, fail to load or be fetched twice         |
| What you are looking at           | `store/uiStore`            | Filters and selection exist only in the browser           |
| Your unsaved work                 | `store/editsStore`         | Survives switching issues; sent to the server on approval |
| Decisions the server refused      | `store/reviewFailureStore` | Must outlive the pane the reviewer has already left       |

### The issue queue

- **Filtering is pure.** `lib/filterIssues.ts` takes the issues and the filters and
  returns the visible list. Search requires every typed word to match the title, body,
  author or `#number`. The filtered list is never stored; it is derived on each render,
  so it cannot go out of sync.
- **Virtualization.** `IssueList` renders only the rows on screen plus a few extra, so
  the list stays fast at any length. Rows carry `aria-posinset` and `aria-setsize`, so a
  screen reader still announces "item 57 of 196".
- **Low confidence** (below 60%, defined once in `domain/confidence.ts`) is marked with
  text, not only colour.
- **Responsive typing.** The search text is deferred with `useDeferredValue`, so
  typing never waits for the list.

### The review pane

- **Only the reviewer's changes are stored.** The edits store holds just what the
  human changed, such as `{ label: 'bug' }`. The screen shows "the AI's value, unless
  the reviewer changed it", computed by pure helpers in `lib/reviewEdits.ts`. The AI's
  original is never overwritten, so "restore the AI draft" means "forget the edit", and
  typing a change back to the original counts as no change.
- **One issue out of the cache, no extra request.** `useIssueQuery` uses TanStack
  Query's `select` to pick one issue from the cached list.
- **`key` resets per-issue state.** The content is rendered with `key={issue.number}`,
  so switching issues builds a fresh view and the scroll position starts at the top.
- **A single-choice label picker** uses native radio buttons: an issue has exactly one
  label, so the control makes any other state impossible, and arrow-key navigation
  comes for free.
- **Issue text is untrusted.** Bodies are written by strangers, so they are rendered as
  plain text, never as HTML.

### Streaming draft replies

The reply does not arrive as one response but as a stream of small events
(server-sent events), so the text appears while the reviewer watches. The wire format
is in [`docs/API.md`](../docs/API.md#the-draft-stream).

- **`api/sse.ts`** parses the format by hand (the browser's `EventSource` only supports
  GET). Network chunks do not respect message boundaries, so it buffers and acts only on
  complete lines. It handles multi-byte characters split between chunks and all three
  line-ending styles.
- **`api/draft.ts`** reads the stream and validates every event. A stream only counts
  as finished if the server's explicit `done` event arrived. A closed connection without
  it is a failure, because a cut-off stream and a finished one both just "end".
- **`hooks/draftState.ts`** models the request as a state machine (idle, streaming, done,
  cancelled, error). Its reducer ignores events that make no sense, which protects against
  races such as pressing Stop just as the last word arrives.
- **`hooks/useDraftReply.ts`** runs the request, writes words into the edits store as
  they arrive, and cancels with an `AbortController`.

Behaviour: a failed draft restores the reviewer's previous text, Stop keeps what was
received, and switching issues closes the connection so nothing keeps streaming (and
costing money) in the background.

### Approving and rejecting

A decision is a TanStack Query **mutation** with an **optimistic update**
(`api/reviewMutation.ts`): the moment the reviewer clicks, the issue leaves the queue and
the next one opens, without waiting for the server. Each step of the mutation has one job:

| Moment      | What happens                                                              |
| ----------- | ------------------------------------------------------------------------- |
| `onMutate`  | Cancel any list refresh in flight, remember the issue, apply the decision |
| `onError`   | Put back exactly that one issue, and record the failure for the banner    |
| `onSuccess` | Replace the prediction with the server's issue, forget the draft edits    |
| `onSettled` | Refresh the list from the server, once, after the last decision finishes  |

- **Rollback restores one issue, not a snapshot of the list.** If #5 and then #6 are
  approved quickly and #5 fails, a snapshot taken before #5 would also undo #6, which
  succeeded (`lib/reviewCache.ts`).
- **Refresh only after the last decision.** Refreshing after the first of two would bring
  back server data from before the second and undo its optimistic change.
- **A failure outlives the pane.** The reviewer is already on the next issue when a
  failure arrives, so it appears in a banner that stays until Try again, Open or Dismiss.
  The failed decision is kept whole, so Try again sends exactly the same thing.
- **Auto-advance** moves to the next issue that still needs a decision, respecting the
  current filters.
- **No deciding on half a sentence.** Approve and Reject are disabled while a draft streams.

### Mock backend

The mock lives in `src/mocks/` and runs entirely in the browser:

1. `generateIssues.ts` builds 250 realistic issues from a seeded random generator, so the
   data is identical on every run: duplicates, wrong and low-confidence labels, and
   issues already reviewed.
2. `db.ts` keeps them in memory and applies decisions. A reload resets it.
3. `handlers.ts` defines the endpoints, validates requests and returns the `400` and `404`
   errors a real server would. For some issues it fails on purpose on the first attempt,
   so error handling can be tried by hand: draft replies for numbers divisible by 9 or 13,
   and review decisions for numbers divisible by 11.
4. A Service Worker intercepts the browser's `fetch` calls and hands them to those
   handlers. The app code is unaware: it calls the same API client either way.

Because the app only knows the API contract, switching to the real backend is a
configuration change, not a code change.

## Project structure

```
web/
  public/        Static files (favicon, the generated mock service worker)
  src/
    api/         The API client, streaming reader, error types, query client,
                 query hooks and the review mutation
    components/
      queue/     The issue list: filter bar, virtualized list, rows
      detail/    The review pane: header, label picker, duplicates, reply editor, actions
      ui/        Small shared pieces (badges)
    domain/      Data shapes (Zod schemas) and business rules
    hooks/       Custom hooks: the draft stream and review actions
    lib/         Pure helper functions: filtering, edits, cache updates, dates
    mocks/       The mock backend
    store/       Zustand stores
  .env.example   Documented configuration
```

## Configuration

| Variable            | Default                          | Purpose                                          |
| ------------------- | -------------------------------- | ------------------------------------------------ |
| `VITE_API_BASE_URL` | `/api`                           | Base URL of the triage API                       |
| `VITE_USE_MOCKS`    | on in development, off in builds | `true` forces the mock on, `false` forces it off |

Copy `.env.example` to `.env.local` to override a value. To use a real backend, set
`VITE_USE_MOCKS=false` and point `VITE_API_BASE_URL` at it.

## Scripts

| Command                | What it does                            |
| ---------------------- | --------------------------------------- |
| `npm run dev`          | Start the dev server                    |
| `npm run build`        | Type-check and build for production     |
| `npm run typecheck`    | Type-check only                         |
| `npm run lint`         | Run oxlint                              |
| `npm run format`       | Format all files with Prettier          |
| `npm run format:check` | Check formatting without changing files |

GitHub Actions runs install, lint, format check and build on every change under `web/`.

## Roadmap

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

Next up: single-key shortcuts for moving through the queue and deciding, then a full
accessibility pass and a dark theme, then screenshots and a hosted demo.

## Known limitations

- The backend is a mock. The contract is written down, but no real server has been tested
  against it yet.
- Decisions cannot be undone from the UI, because the contract has no "back to pending"
  call.
- Regenerating a draft replaces the text in the editor (a failed attempt restores it, a
  successful one does not).
- The repository has no automated test suite yet. Behaviour has been checked with scripts
  and in a real browser (Chrome), not in Safari or Firefox.
