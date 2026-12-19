# API contract

This is the contract between the Go backend and the web dashboard. The
dashboard is written against it, and its mock backend (Milestone 3) follows it.
The backend must return exactly these shapes. The dashboard checks every
response at runtime with the Zod schemas in `web/src/domain/issue.ts`, so a
mismatch shows up as a clear error instead of a broken screen.

All bodies are JSON. Field names are `camelCase`.

## Endpoints

| Method | Path                          | Purpose                                     | Milestone |
| ------ | ----------------------------- | ------------------------------------------- | --------- |
| GET    | `/api/issues`                 | List every issue in the review queue        | 2         |
| PUT    | `/api/issues/{number}/review` | Record a human decision, return the issue   | 2         |
| POST   | `/api/issues/{number}/draft`  | Stream a drafted reply (server-sent events) | 6         |

The draft endpoint is specified in Milestone 6, when the dashboard first uses it.

Behaviour notes:

- `GET /api/issues` returns the **newest issue first**. The dashboard shows the
  list in the order it receives it.
- `PUT .../review` replaces the issue's `status` and `reply`, and sets
  `classification.label` to the label the reviewer chose. `confidence` and
  `reason` keep the values the model reported.

## Types

### Issue

| Field            | Type                              | Notes                                                       |
| ---------------- | --------------------------------- | ----------------------------------------------------------- |
| `number`         | integer, at least 1               | The GitHub issue number. Identifies the issue.              |
| `title`          | non-empty string                  |                                                             |
| `body`           | string                            | Plain text. The dashboard never renders it as HTML.         |
| `author`         | non-empty string                  | GitHub username.                                            |
| `createdAt`      | string, ISO 8601 date and time    | `2026-12-01T09:30:00Z`. Offsets like `+01:00` are accepted. |
| `status`         | `pending`, `approved`, `rejected` | Where the issue is in human review.                         |
| `classification` | Classification                    | The model's answer.                                         |
| `duplicates`     | array of DuplicateCandidate       | Empty array when none were found.                           |
| `reply`          | string or `null`                  | The drafted reply, `null` until one exists.                 |

### Classification

| Field        | Type                         | Notes                                  |
| ------------ | ---------------------------- | -------------------------------------- |
| `label`      | `bug`, `feature`, `question` | Matches the `Label` constants in Go.   |
| `confidence` | number from 0 to 1           |                                        |
| `reason`     | string                       | The model's explanation for the label. |

### DuplicateCandidate

| Field        | Type                | Notes                                  |
| ------------ | ------------------- | -------------------------------------- |
| `number`     | integer, at least 1 | Issue number of the possible original. |
| `title`      | string              |                                        |
| `similarity` | number from 0 to 1  |                                        |

### ReviewDecision (request body of the review endpoint)

| Field    | Type                         | Notes                              |
| -------- | ---------------------------- | ---------------------------------- |
| `status` | `approved` or `rejected`     | `pending` is not a valid decision. |
| `label`  | `bug`, `feature`, `question` | The label after the human's check. |
| `reply`  | string or `null`             | The reply after the human's edits. |

## Example

`GET /api/issues` returns an array of issues:

```json
[
  {
    "number": 142,
    "title": "App crashes when saving an empty form",
    "body": "Clicking Save with no fields filled in throws an unhandled exception.",
    "author": "octocat",
    "createdAt": "2026-12-01T09:30:00Z",
    "status": "pending",
    "classification": {
      "label": "bug",
      "confidence": 0.93,
      "reason": "Describes a crash with clear steps to reproduce."
    },
    "duplicates": [
      {
        "number": 97,
        "title": "Crash on empty form submit",
        "similarity": 0.88
      }
    ],
    "reply": null
  }
]
```

`PUT /api/issues/142/review` with this body:

```json
{
  "status": "approved",
  "label": "bug",
  "reply": "Thanks for the report! We are looking into it."
}
```

returns the updated issue, with `status` set to `approved` and `reply` set to the text that was sent.

## Errors

Use normal HTTP status codes. Any non-2xx response is shown to the reviewer as
a failed request, and an optimistic update is rolled back.

| Status | Meaning                                      |
| ------ | -------------------------------------------- |
| 400    | The request body does not match the contract |
| 404    | No issue with that number                    |
| 500    | Unexpected server error                      |

## What the backend still needs to add

Compared with `internal/triage/types.go` today:

- **JSON tags.** `Issue` has no `json` tags, so Go would send `Number`, `Title`
  and `Body`. The dashboard expects `number`, `title` and `body`.
- **New fields on Issue:** `author`, `createdAt`, `status`, `duplicates`, `reply`.
- **Classification** already matches: `label`, `confidence`, `reason`.
- **CORS or a proxy.** When the dashboard runs on `localhost:5173` and the Go
  server on another port, the browser blocks requests unless the server allows
  that origin or the Vite dev server proxies `/api` to it.

## The mock backend

Until the Go server exists, the dashboard runs against a mock backend built with
[Mock Service Worker](https://mswjs.io) (`web/src/mocks/`). It runs inside the
browser, so no server needs to be started. It follows this contract, including
the error cases:

- `GET /api/issues` returns 250 generated issues, with a 400 ms delay so loading
  states are visible. The data is deterministic: the same seed always produces
  the same issues.
- `PUT /api/issues/{number}/review` validates the body with the same schema the
  dashboard uses and answers `400` for a bad body or issue number, and `404` for
  an unknown issue. Accepted decisions are kept in memory until the page reloads.

To use a real backend instead, set `VITE_USE_MOCKS=false` and point
`VITE_API_BASE_URL` at it.
