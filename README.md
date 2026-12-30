# Issue Triage

An LLM-powered service that triages GitHub issues: labels them, finds duplicates and drafts replies for a human to approve.

Status: early development. The Go backend can classify a single issue with Claude on Amazon Bedrock, an evaluation harness measures how well it does (see [Evaluation](#evaluation)), a webhook receiver accepts GitHub issue events after checking their signature, and the review dashboard runs against a mock API. The database storage, queue, duplicate detection and deployment are still in progress or to come (see the [roadmap](#roadmap)).

The guiding principle is simple: **the AI proposes, a maintainer decides.** Nothing the model produces reaches GitHub until a person has approved it.

**Try the dashboard:** <https://shihab-github.github.io/issue-triage/> (runs in your browser against a mock backend; available once GitHub Pages is enabled for the repository).

![The review dashboard](docs/screenshots/review-light.png)

## How it will work

```mermaid
flowchart LR
    GH[GitHub webhook] --> R[Receiver]
    R --> Q[(Queue)]
    Q --> W[Worker]
    W --> B[Claude on Amazon Bedrock]
    W --> DB[(Postgres + pgvector)]
    API[REST API] --> DB
    D[Review dashboard] --> API
```

This diagram shows the planned design. The worker calls the model to label an issue, find likely duplicates and draft a reply. A maintainer reviews the result in the dashboard before anything is posted.

## What works today

- **Issue classifier (`cmd/classify`):** a command-line program that classifies one issue as `bug`, `feature` or `question` and prints the label, a confidence score, a short reason and the token usage.
- **Bedrock client (`internal/bedrock`):** a small wrapper around the Amazon Bedrock Converse API that returns the model's text and token counts. The rest of the code does not depend on AWS details, so another model backend can be added later.
- **Response handling (`internal/triage`):** the system prompt, a builder that wraps the issue text in `<issue>` tags, and a parser that checks the model's JSON before anything uses it.
- **Evaluation harness (`cmd/fetchissues`, `cmd/review`, `cmd/split`, `cmd/eval`, `internal/eval`):** collects labeled issues from GitHub, lets a person verify the labels by hand, splits them into dev and test sets, runs the classifier and prints accuracy, per-class recall and precision, a confusion matrix, confidence buckets, mistakes and cost.
- **Webhook receiver (`cmd/server`, `internal/webhook`):** an HTTP server that accepts GitHub `issues` webhooks. It verifies the HMAC-SHA256 signature over the raw request body before it reads anything else, limits the body size, answers quickly, and hands each newly opened issue to a receiver interface. Verified issues are stored in Postgres (`internal/store`), and a repeated delivery of the same event is stored only once. It is covered by unit tests, including GitHub's documented signature example (see [Run the webhook server](#run-the-webhook-server)).
- **Duplicate search (`cmd/embedissues`, `cmd/pairs`, `cmd/pairscore`, `internal/embedding`, `internal/store`):** turns each issue into an embedding with Amazon Titan Text Embeddings V2, stores it in Postgres with pgvector, and finds the earlier issues in the same repository that are closest in meaning. The score cut-off was chosen from a measured pair review (see [Duplicate detection](#duplicate-detection)). It is not yet connected to the webhook; that comes with the queue and worker.
- **Review dashboard (`web/`):** a React and TypeScript dashboard with a queue, a detail pane, streamed draft replies and approve or reject, built against the API contract in `docs/API.md` and a mock backend.
- **CI for the dashboard** with GitHub Actions.

## Try the classifier

You need:

- Go (the version is in `go.mod`)
- An AWS account with access to Claude Haiku 4.5 in Amazon Bedrock. Anthropic models need a one-time use case form, submitted in the Bedrock console.
- A Bedrock API key

Set the key in your terminal session without putting it in a file or in your shell history:

```bash
read -s AWS_BEARER_TOKEN_BEDROCK
export AWS_BEARER_TOKEN_BEDROCK
```

Then run the classifier:

```bash
go run ./cmd/classify \
  -title "App crashes when I click save" \
  -body "After upgrading to 2.3 the app closes immediately when I click save. It worked in 2.2."
```

Example output:

```
label:      bug
confidence: 0.95
reason:     User reports app crashing after upgrade when performing a specific action (clicking save)
tokens:     178 in, 38 out
```

Optional flags: `-region` (default `eu-north-1`) and `-model` (default is the EU inference profile for Claude Haiku 4.5).

Never commit API keys. `.gitignore` excludes `.env` files and common key file types, and the key above only lives in your terminal session.

## Run the webhook server

You need Go. The webhook secret is a random string that you make up and later enter in the GitHub webhook settings as well. Generate one with `openssl rand -hex 32`, and set it in your terminal session only:

```bash
read -s GITHUB_WEBHOOK_SECRET
export GITHUB_WEBHOOK_SECRET
export DATABASE_URL='postgres://triage:triage-local-dev@127.0.0.1:5432/triage'
docker compose up -d
go run ./cmd/server
```

`docker-compose.yml` starts a local Postgres with the pgvector extension, and the SQL files in `migrations/` create the tables the first time it starts. The password in that URL is a throwaway for local development.

To try it without GitHub, send a signed request yourself:

```bash
body='{"action":"opened","issue":{"number":1,"title":"x","body":"y","html_url":"u"},"repository":{"full_name":"a/b"}}'
sig=$(printf '%s' "$body" | openssl dgst -sha256 -hmac "$GITHUB_WEBHOOK_SECRET" | sed 's/^.* //')
curl -i -X POST localhost:8080/webhook/github \
  -H "X-GitHub-Event: issues" -H "X-GitHub-Delivery: test-1" \
  -H "X-Hub-Signature-256: sha256=$sig" -d "$body"
```

A valid request answers `202`, and a wrong signature answers `401`. `GET /healthz` answers `ok`. Run the tests with `go test ./internal/webhook`.

## Evaluation

How good is the classifier? It is measured, not guessed.

- **Dataset:** 145 issues from [chartjs/Chart.js](https://github.com/chartjs/Chart.js), each labeled `bug`, `feature` or `question`. The starting point was the maintainers' labels. Every label was then checked by hand against written rules ([docs/LABELING.md](docs/LABELING.md)), judging only from the title and body, which is all the classifier sees.
- **Blind audit:** a second pass showed 51 issues with no labels and no model answers, mixed with control items. It changed 22 labels, and about a quarter of the control items changed as well (4 of 14). So the labels themselves are fuzzy, which limits the accuracy anyone can measure.
- **Split:** 101 dev issues for tuning and 44 test issues used once at the end. The split is stratified and deterministic, and it was never redone after tuning.

| Prompt | Dev accuracy | Test accuracy |
| ------ | ------------ | ------------- |
| v1: asks for one of three labels, no definitions | 76.2% (77/101) | not run |
| v2: adds definitions and tie-breakers from the labeling rules | 79.2% (80/101) | **72.7% (32/44)** |

A third prompt that told the model to prefer `question` when unsure changed 2 of 101 predictions and was dropped. Always answering `question` would score 43% on the test set.

What the mistakes show:

- Most errors are `question` mixed up with `bug` or `feature`. A report such as "I want to set X" can be a request or a how-to, depending on whether the option already exists, and the model cannot see the documentation.
- The model finds almost every real `feature` but also calls many questions `feature`, so its precision for that class is only about 55%.
- Stated confidence is a weak signal: answers at 0.90 and above were right about 82% of the time, against 67% to 78% for the rest.

Limits: 44 test issues give a range of about plus or minus 13 points, all issues come from one repository, one person labeled them, and the bug and question labels were only partly re-checked.

The cost is about US$1.1 per 1,000 issues with Claude Haiku 4.5 at the Stockholm Bedrock prices.

To repeat the run, collect and label your own issues with `cmd/fetchissues` and `cmd/review`, split them with `cmd/split`, then run `go run ./cmd/eval -split dev`. The raw issue text is not committed because it is third-party content. The labels are in [docs/eval/labels.csv](docs/eval/labels.csv).

## Duplicate detection

Can a similarity score find duplicate issues? It was measured before choosing a cut-off.

- **How it works:** each issue (title first, then body, at most 8,000 characters) becomes a 1,024-number vector. Postgres with pgvector returns the earlier issues in the same repository with the highest cosine similarity, and an HNSW index keeps the search fast.
- **Review:** the 40 most similar pairs among the 145 issues, plus 10 random control pairs from lower ranks, were shuffled and shown without their scores (`cmd/pairsheet`). Each pair got one label: `d` duplicate (same problem), `r` related (same area, different problem) or `x` different.
- **Who labeled:** the labels come from Claude, a language model, not from a maintainer. Eleven pairs were looked at a second time and 10 kept their label, which shows consistency, not agreement with a human. The labels are in [docs/eval/pair-labels.csv](docs/eval/pair-labels.csv) and are marked `claude`.

| Suggest pairs at or above | Pairs | Real duplicates | Precision |
| ------------------------- | ----- | --------------- | --------- |
| 0.85                      | 2     | 1               | 50%       |
| 0.70                      | 5     | 3               | 60%       |
| 0.65                      | 7     | 3               | 43%       |
| 0.62                      | 15    | 6               | 40%       |
| 0.60                      | 22    | 6               | 27%       |
| 0.55                      | 40    | 6               | 15%       |

What it shows:

- All 6 duplicates are in the top 14 of about 10,400 possible pairs, with scores from 0.625 up, so the ranking puts real duplicates first. None of the 10 random control pairs was a duplicate.
- No cut-off gives high precision. The score measures closeness of topic, not "same problem": one real duplicate scored 0.74, while two different bugs in the same code scored 0.87.
- **Decision:** show at most 3 candidates with a score of at least 0.62, ranked, with the score visible, and never act on them automatically. A maintainer decides.

Limits: only 6 duplicates were found, one repository, a 145-issue sample, one labeler (a language model), and recall can only be partly checked. With the second-pass label, 7 pairs count as duplicates and the lowest scores 0.565, below the cut-off, so about one real duplicate in seven could be missed.

To repeat it: `go run ./cmd/embedissues`, then `go run ./cmd/pairsheet`, label the sheet, then `go run ./cmd/pairscore`. Embedding the 145 issues used about 48,000 tokens.

## Design notes

- **Issue text is untrusted input.** It is written by strangers, so the system prompt tells the model to treat everything inside the `<issue>` tags as data and never follow instructions found there. This is a first layer only. Attacks against it, and a stronger defense, are planned for the security phase.
- **Model output is validated.** The parser extracts the JSON object from the answer and checks the label and the confidence range, so a malformed or unexpected answer is rejected instead of being passed on.
- **Predictable answers.** The call uses temperature 0 and a cap on output tokens, which keeps classification consistent and the cost bounded.
- **Model calls go through one small client.** This keeps AWS details in a single place, so a self-hosted model can be added and compared with Bedrock later.
- **Webhook requests are verified before they are trusted.** The signature is checked over the raw bytes with a constant-time comparison, the JSON is only parsed afterwards, and every authentication failure gets the same `401` answer so a caller learns nothing. The server also limits the body size, uses read and write timeouts, and shuts down gracefully.
- **Each GitHub delivery is identified by its delivery id.** The id is the key for storing an issue only once, because GitHub can deliver the same event more than once.
- **Secrets stay out of the repository.** The webhook secret and the database address are read from environment variables.

## Repository layout

| Folder       | What lives there                                          |
| ------------ | --------------------------------------------------------- |
| `cmd/`       | Go entry points (command-line programs and the server)    |
| `internal/`  | Go packages: Bedrock client, triage logic, webhook handler |
| `migrations/`| SQL that creates the database tables                      |
| `web/`       | React + TypeScript review dashboard (see `web/README.md`) |
| `docs/`      | API contract, labeling rules and evaluation labels        |
| `.github/`   | GitHub Actions workflows                                  |

## Roadmap

Backend and infrastructure:

- [x] Project setup, Bedrock access and a working single-issue classifier
- [x] Evaluation harness: measure accuracy on human-labeled issues
- [x] Webhook receiver with signature verification
- [x] Postgres storage with one row per GitHub delivery
- [x] Duplicate search with embeddings and pgvector, with a measured cut-off
- [ ] Queue and worker with timeouts, retries, a dead-letter queue and idempotency
- [ ] Security pass: prompt-injection tests, least-privilege permissions and secrets handling
- [ ] Resilience: circuit breaker and fallback for model calls
- [ ] Observability: structured logs, Prometheus metrics, OpenTelemetry traces and Grafana dashboards
- [ ] REST API that implements `docs/API.md`
- [ ] Backend tests and CI
- [ ] Docker and deployment to GCP (Cloud Run, then GKE)
- [ ] Kubernetes: health probes, resource limits, autoscaling and a load test
- [ ] Cost optimization, and a comparison with a self-hosted model

The dashboard has its own roadmap in `web/README.md`.
