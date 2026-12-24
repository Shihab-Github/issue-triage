# Issue Triage Dashboard

A review inbox for AI-triaged GitHub issues.

A backend uses an LLM to label incoming issues, flag likely duplicates and draft a
first reply. This dashboard is the human checkpoint in front of it. The principle is
simple: **the AI proposes, a maintainer decides.** Nothing the model produces reaches
GitHub until a person has looked at it, corrected it if needed, and approved it.

> **Status:** the dashboard is feature-complete (see the [roadmap](#roadmap)). The Go
> backend is not ready yet, so the dashboard runs against a mock that follows the real
> API contract.

**Live demo:** <https://shihab-github.github.io/issue-triage/> (once GitHub Pages is
switched on, see [Deploying the demo](#deploying-the-demo)). It runs entirely in your
browser: a mock backend answers the requests, and a page reload resets everything.

![The review pane in light mode](../docs/screenshots/review-light.png)

<details>
<summary>More screenshots</summary>

| Dark theme                                                      | A draft reply streaming in                                                                  |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| ![Review pane, dark theme](../docs/screenshots/review-dark.png) | ![A draft being written, with Stop available](../docs/screenshots/draft-streaming-dark.png) |
| **A decision the server refused: rolled back, with Try again**  | **The keyboard shortcuts**                                                                  |
| ![Rollback banner](../docs/screenshots/rollback-light.png)      | ![Shortcuts dialog](../docs/screenshots/shortcuts-light.png)                                |

</details>

## What it does

- **A fast queue** of hundreds of issues: search, filter by status, label and
  confidence, and see at a glance where the AI was unsure.
- **A review pane** that shows the AI's label, its confidence and its own reasoning,
  the issues it thinks are duplicates, and a draft reply.
- **Overrule the AI**: change the label, edit the reply, or have the AI write a
  new draft that streams in word by word (with Stop).
- **Approve or reject** with an instant response: the screen updates immediately,
  and is rolled back with a clear message if the server refuses.
- **Work from the keyboard**: move through the queue, decide, and search without
  touching the mouse. Press `?` in the app to see the shortcuts.
- **Accessible and themeable**: the queue is a proper listbox for screen readers, focus is
  never lost after a decision, decisions are announced, and there is a light, dark or
  follow-the-system theme.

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
| Press `j` and `k`                                 | The open issue moves down and up the queue, and the list scrolls to follow          |
| Press `/`, type, then press `Esc`                 | The search box takes focus and the typed text is kept; `j` and `k` walk the results |
| Open an issue and press `a`, or `x`               | Approve or reject, with the same instant update as the buttons                      |
| Hold down `a`                                     | Exactly one issue is approved, not a whole page of them                             |
| Press `?`                                         | A dialog lists every shortcut; `Esc` closes it                                      |
| Press `Tab` once on a fresh page                  | A "Skip to issue queue" link appears; `Enter` puts the focus in the list            |
| Click **Approve**, then press `ArrowDown`         | Focus stayed in the list, so the keys keep working; the decision is announced       |
| Change **Theme** in the header                    | Light, dark or System; the choice survives a reload and System follows the OS live  |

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

```mermaid
flowchart TD
    UI["React components"] -->|"read state, call actions"| H["Hooks"]
    H --> Z["Zustand stores<br/>filters, selection, edits, failures, theme"]
    H --> Q["TanStack Query<br/>the one copy of server data"]
    Q --> C["api/client.ts"]
    C -->|"every response is parsed"| S["Zod schemas<br/>the trust boundary"]
    C --> F["fetch"]
    F -->|"demo and development"| M["Mock backend in a Service Worker (MSW)"]
    F -->|"later"| G["Go backend"]
```

What happens when you press **Approve**, the interesting path through the app:

```mermaid
sequenceDiagram
    actor R as Reviewer
    participant UI as Detail pane
    participant Q as Query cache
    participant API as Server (mock)
    R->>UI: presses a
    UI->>Q: remove the issue from the queue now (optimistic)
    UI->>UI: select the next issue, move focus, announce "Approved #N."
    UI->>API: PUT /issues/N/review
    alt server accepts
        API-->>Q: confirmed, refetch quietly
    else server refuses
        API-->>Q: error
        Q->>Q: put back only that issue
        Q->>UI: failure banner with Try again
    end
```

## Key decisions

The choices a reviewer of this codebase is most likely to ask about, and what each one cost.

| Decision                                                                     | Why                                                                                                               | What it costs                                                    |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Zod schemas are the single source of truth; TypeScript types are derived     | The compiler cannot see the network. A parsed response is the only way a type is actually true                    | A little runtime work on every response                          |
| Server data lives in TanStack Query only; Zustand holds UI state             | One copy of server data cannot drift out of sync with itself                                                      | Two libraries to learn instead of one                            |
| Optimistic approve and reject, rolled back per issue                         | A reviewer clearing a backlog cannot wait on a round trip for every decision                                      | Rollback and failure UI have to be right                         |
| Streaming draft replies over `fetch` and `ReadableStream`, not `EventSource` | `EventSource` cannot send a POST body or custom headers                                                           | A small hand-written SSE parser, with tests of its edge cases    |
| A virtualized list, as an ARIA listbox with `aria-activedescendant`          | 250 issues now and thousands later; one Tab stop, and rows can be created and destroyed freely                    | Keyboard handling is written by hand, not inherited from buttons |
| Single-key shortcuts that call the same functions as the buttons             | The keyboard cannot skip a guard (such as stopping a running draft)                                               | Needs care around typing targets and held keys                   |
| Design tokens for every colour                                               | A theme is one block of variables, with no component changes                                                      | A small vocabulary of colour names to learn                      |
| A mock backend that follows `docs/API.md`, with seeded data                  | The frontend could be built and demonstrated before the backend existed. The same issue always fails the same way | The mock must be kept in step with the contract                  |
| No unit-test suite yet                                                       | Time went to the interaction design. Behaviour was checked with scripts and in a real browser                     | Regressions are caught by hand until tests are added (see below) |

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

### Keyboard workflow

Reviewing hundreds of issues is repetitive work, and the fastest tool for repetitive
work is the keyboard. The shortcuts are single keys, like Gmail's or GitHub's:

| Key | Action                     |
| --- | -------------------------- |
| `j` | Next issue                 |
| `k` | Previous issue             |
| `/` | Focus the search box       |
| `a` | Approve the open issue     |
| `x` | Reject the open issue      |
| `?` | Show or hide the shortcuts |

How it is built:

- **One table is the source of truth** (`lib/shortcuts.ts`). The key matching and the help
  dialog both read it, so the dialog can never list a key that does not work.
- **A pure function decides what a key press means** (`actionForKeyEvent`). It takes a plain
  object and returns an action name or `null`, so every rule can be tested without a browser.
- **One hook owns the listener** (`hooks/useShortcuts.ts`). Components give it the handlers
  they own: `App` handles `j`, `k`, `/` and `?`; the detail pane handles `a` and `x`, because
  only it knows the open issue's label and reply. A missing handler means the key is ignored.
- **The keyboard and the buttons run the same functions.** `a` calls the very `approve()` the
  button calls, so the keyboard cannot skip a step (such as stopping a running draft), now or
  after a later change.

Rules that keep the shortcuts safe:

- **Never while typing.** Keys are ignored in text boxes, text areas and drop-downs, so a reply
  containing the letter "a" does not approve anything.
- **Never as a key combination.** Ctrl, Cmd and Alt are left to the browser (Cmd+A selects all).
  Shift is not checked, because on a German keyboard `/` is Shift+7 and `?` is Shift+ß.
- **A held-down decision key counts once.** Browsers repeat a held key about 30 times a second;
  navigation may repeat, decisions may not.
- **Same limits as the buttons.** Nothing happens on an already decided issue, while a decision
  is saving, or while a draft is still streaming.
- **The help dialog is a native `<dialog>`**, opened with `showModal()`. The browser provides the
  focus trap, `Esc` to close and the inert page behind it, instead of hand-written code. The
  shortcuts are paused while it is open.
- **The selected row stays on screen.** After a change of selection, the virtualized list scrolls
  just far enough to show it.

### Accessibility

The queue is one **ARIA listbox** instead of hundreds of buttons.

- **One Tab stop.** The list takes focus; `ArrowUp`, `ArrowDown`, `Home`, `End`, `PageUp` and
  `PageDown` move the selection (no wrap-around). Rows are never focused: the listbox points at
  the selected row with `aria-activedescendant`, which is what makes it work with a virtualized
  list whose rows come and go. Tab stops on the page dropped from 31 to 12.
- **State is exposed.** Rows are `role="option"` with `aria-selected`, and `aria-posinset` and
  `aria-setsize` give the position in the whole list, not just the rows currently drawn.
- **Focus is never dropped.** When the focused element disappears (the issue was decided and left
  the queue) browsers move focus to `<body>`. Deciding an issue now moves focus back to the list, and
  if nothing is left it goes to the "no issues match" message.
- **Decisions are announced** through a polite live region ("Approved #350."). Each message is a
  new element so that the same text twice is announced twice.
- **Skip links** let keyboard users jump to the queue or the detail pane.
- **Motion** respects `prefers-reduced-motion` (`motion-reduce:`).
- **Checked with axe-core** in light and dark: 0 violations in the initial state, with an issue
  open, with the help dialog open and with a failure banner showing. Automated tools missed the
  lost focus, the tab stops and the missing selected state, which a manual keyboard pass found.

### Themes

- **Colours are tokens.** Components say `text-fg`, `bg-surface`, `border-line`, `bg-danger-soft`;
  `index.css` defines each meaning once for light (`:root`) and once for dark (`.dark`). Adding a
  theme means one more block, with no component changes.
- **Choice versus result.** The user chooses System, Light or Dark; System resolves to light or
  dark from the OS, live (`matchMedia` change event). The choice is stored in `localStorage`,
  validated on read because storage is untrusted, and survives storage being blocked.
- **No white flash.** A tiny inline script in `index.html` sets the `dark` class before the first
  paint. A test checks that it gives the same answer as the TypeScript rule.
- **Contrast is measured.** Muted text is at least 4.5:1, and the borders of inputs at least 3:1,
  in both themes.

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
    components/  Header pieces (pending count, saving indicator, failure banner,
                 shortcut help, theme select, skip links, announcer) and the folders below
      queue/     The issue list: filter bar, virtualized list, rows
      detail/    The review pane: header, label picker, duplicates, reply editor, actions
      ui/        Small shared pieces (badges)
    domain/      Data shapes (Zod schemas) and business rules
    hooks/       Custom hooks: the draft stream, review actions, keyboard shortcuts and the theme
    lib/         Pure helper functions: filtering, edits, cache updates, shortcuts, focus targets, theme, dates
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

## Deploying the demo

The demo is a static site: the production build with the mock backend switched on
(`VITE_USE_MOCKS=true`). Nothing runs on a server.

Two settings make that work on a GitHub Pages project site, which is served from
`/<repository-name>/` and not from the root of a domain:

- `VITE_BASE_PATH=/issue-triage/` tells the build where the site lives, so script, style
  and image links start with that path.
- The mock's service-worker script is requested from the same base path (see
  `src/mocks/enable.ts`). A service worker only controls pages inside its own folder.

To build the same thing locally:

```
VITE_USE_MOCKS=true VITE_BASE_PATH=/issue-triage/ npm run build
```

A workflow template, `docs/deploy-demo.yml`, builds and publishes it on every change under
`web/`. To switch it on, move it into `.github/workflows/` and, in the repository settings
under **Pages**, set the source to **GitHub Actions**.

## Roadmap

| #   | Milestone                     | Status |
| --- | ----------------------------- | ------ |
| 1   | Scaffold and CI               | Done   |
| 2   | Domain types and API contract | Done   |
| 3   | Mock backend                  | Done   |
| 4   | Issue queue                   | Done   |
| 5   | Detail pane                   | Done   |
| 6   | Streaming draft replies       | Done   |
| 7   | Approve and reject            | Done   |
| 8   | Keyboard workflow             | Done   |
| 9   | Accessibility and dark mode   | Done   |
| 10  | Polish and demo               | Done   |

Next: connect the dashboard to the real Go backend, then add an automated test suite.

## Known limitations

- The backend is a mock. The contract is written down, but no real server has been tested
  against it yet.
- Decisions cannot be undone from the UI, because the contract has no "back to pending"
  call. This matters more with single-key shortcuts: a deliberate second press of `a` approves
  the next issue straight away. An undo toast is the natural fix and needs a contract change.
- Regenerating a draft replaces the text in the editor (a failed attempt restores it, a
  successful one does not).
- The repository has no automated test suite yet. Behaviour has been checked with scripts
  and in a real browser (Chrome), not in Safari or Firefox.
- Accessibility was checked with axe-core and the keyboard, not with a real screen reader
  (NVDA, VoiceOver). Forced-colours mode is untested.
- The layout is two fixed panes: it is not responsive, and does not reflow at narrow widths
  or 400% zoom.
- The theme choice is not synced between open tabs.
