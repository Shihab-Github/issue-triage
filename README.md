# Issue Triage

An LLM-powered service that triages GitHub issues: labels them, finds duplicates and drafts replies for a human to approve.

Status: early development. The Go backend can classify a single issue with Claude on Amazon Bedrock, an evaluation harness measures how well it does (see [Evaluation](#evaluation)), and the review dashboard runs against a mock API. The webhook receiver, queue, database and deployment are still to come (see the [roadmap](#roadmap)).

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

## Design notes

- **Issue text is untrusted input.** It is written by strangers, so the system prompt tells the model to treat everything inside the `<issue>` tags as data and never follow instructions found there. This is a first layer only. Attacks against it, and a stronger defense, are planned for the security phase.
- **Model output is validated.** The parser extracts the JSON object from the answer and checks the label and the confidence range, so a malformed or unexpected answer is rejected instead of being passed on.
- **Predictable answers.** The call uses temperature 0 and a cap on output tokens, which keeps classification consistent and the cost bounded.
- **Model calls go through one small client.** This keeps AWS details in a single place, so a self-hosted model can be added and compared with Bedrock later.

## Repository layout

| Folder       | What lives there                                          |
| ------------ | --------------------------------------------------------- |
| `cmd/`       | Go entry points (command-line programs and the server)    |
| `internal/`  | Go packages: Bedrock client and triage logic              |
| `web/`       | React + TypeScript review dashboard (see `web/README.md`) |
| `docs/`      | API contract, labeling rules and evaluation labels        |
| `.github/`   | GitHub Actions workflows                                  |

## Roadmap

Backend and infrastructure:

- [x] Project setup, Bedrock access and a working single-issue classifier
- [x] Evaluation harness: measure accuracy on human-labeled issues
- [ ] Webhook receiver with signature verification and a Postgres database
- [ ] Duplicate detection with embeddings and pgvector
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
