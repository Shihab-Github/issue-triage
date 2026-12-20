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

The draft endpoint answers with a stream, not a JSON document. It is specified
in [The draft stream](#the-draft-stream).

Behaviour notes:

- `GET /api/issues` returns the **newest issue first**. The dashboard shows the
  list in the order it receives it.
- `PUT .../review` replaces the issue's `status` and `reply`, and sets
  `classification.label` to the label the reviewer chose. `confidence` and
  `reason` keep the values the model reported.
- The dashboard sends `reply: null` when it **rejects** an issue (a rejected issue
  gets no reply) and when it approves with an empty reply box.
- The dashboard is **optimistic**: it shows the decision as made the moment the
  reviewer clicks, before this request is answered. A non-2xx answer (or no answer)
  makes it undo that change and tell the reviewer, so the endpoint must report
  failure honestly with a status code, never `200` for a decision it did not save.
- The response must be the **updated issue** in full. The dashboard replaces its
  own prediction with it.
- Decisions on different issues can be in flight at the same time, and sending the
  same decision twice (a retry) must be safe.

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

## The draft stream

`POST /api/issues/{number}/draft` asks the model to write a reply to the issue.
It has no request body. Instead of waiting for the whole reply, the server sends
it piece by piece as **server-sent events** (SSE), so the reviewer watches the
text appear.

The response has status `200` and these headers:

```
Content-Type: text/event-stream
Cache-Control: no-cache
```

The body is a series of messages. Each message is one line starting with `data: `
followed by a JSON object, and a blank line ends the message:

```
data: {"type":"delta","text":"Hi @octocat, "}

data: {"type":"delta","text":"thanks for opening this."}

data: {"type":"done"}

```

### Events

| `type`  | Fields    | Meaning                                                           |
| ------- | --------- | ----------------------------------------------------------------- |
| `delta` | `text`    | A piece of the reply. The pieces, joined in order, are the reply. |
| `done`  |           | The reply is complete. This is always the last event.             |
| `error` | `message` | The server gave up part-way. The reply is incomplete.             |

### Rules

- **`done` is required.** A stream that closes without `done` is treated as a
  failure (a dropped connection), never as a finished reply. Pieces received so
  far are discarded.
- **Pieces are joined exactly as sent.** Include spaces and line breaks inside
  `text`; the dashboard adds nothing between pieces.
- **Errors before the stream starts** use a normal HTTP status and a JSON body,
  like the other endpoints: `404` for an unknown issue, `400` for a bad number.
  Once the `200` has been sent, failures can only be reported with an `error` event.
- **The dashboard may cancel at any time** (the reviewer presses Stop, or opens
  another issue) by closing the connection. The server should notice and stop
  calling the model, which saves money.
- Lines starting with `:` are comments. A server may send one every few seconds
  as a keep-alive.

### Notes for the Go implementation

- Convert the `http.ResponseWriter` to an `http.Flusher` and call `Flush()` after
  every event. Without flushing, Go buffers the output and the dashboard sees
  nothing until the end.
- Watch `r.Context().Done()` to detect a cancelled client.
- Behind a reverse proxy such as nginx, response buffering must be off (for
  nginx, the header `X-Accel-Buffering: no`), or the events arrive in one lump.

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
- **The draft stream.** `POST /api/issues/{number}/draft` as specified in
  [The draft stream](#the-draft-stream): flush after every event, always end with
  `done`, and stop the model call when the client disconnects.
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
  Issue numbers divisible by 11 answer `500` on the **first** attempt (and change
  nothing), so rollback and "Try again" can be tried by hand; the retry succeeds.

- `POST /api/issues/{number}/draft` streams a templated reply built from the
  issue's author, label and duplicates: a 600 ms "thinking" pause, then one word
  every 35 ms. To exercise the dashboard's error handling it misbehaves on the
  **first** attempt for some issues, and works on the retry:
  - issue numbers divisible by 9 send an `error` event after a few words;
  - issue numbers divisible by 13 close the connection without `done`.

To use a real backend instead, set `VITE_USE_MOCKS=false` and point
`VITE_API_BASE_URL` at it.
