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
| 4   | Issue queue                   | Not started |
| 5   | Detail pane                   | Not started |
| 6   | Streaming draft replies       | Not started |
| 7   | Approve and reject            | Not started |
| 8   | Keyboard workflow             | Not started |
| 9   | Accessibility and dark mode   | Not started |
| 10  | Polish and demo               | Not started |

## Tech stack

- React 19 and TypeScript (strict mode)
- Vite for development and builds
- Tailwind CSS v4 for styling
- Zod for runtime validation of API data
- Mock Service Worker (MSW) for the mock backend
- oxlint and Prettier, enforced in CI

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
   `400` and `404` errors a real server would.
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
