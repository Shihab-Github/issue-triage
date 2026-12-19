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
| 3   | Mock backend                  | Not started |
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

### Configuration

| Variable            | Default | Purpose                    |
| ------------------- | ------- | -------------------------- |
| `VITE_API_BASE_URL` | `/api`  | Base URL of the triage API |

Copy `.env.example` to `.env.local` to override a value.

## Getting started

```bash
cd web
npm install
npm run dev
```

Then open http://localhost:5173.

## Scripts

| Command                | What it does                            |
| ---------------------- | --------------------------------------- |
| `npm run dev`          | Start the dev server                    |
| `npm run build`        | Type-check and build for production     |
| `npm run typecheck`    | Type-check only                         |
| `npm run lint`         | Run oxlint                              |
| `npm run format`       | Format all files with Prettier          |
| `npm run format:check` | Check formatting without changing files |
