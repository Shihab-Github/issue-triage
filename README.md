# Issue Triage

An LLM-powered service that triages GitHub issues: labels them, finds duplicates and drafts replies for a human to approve.

Status: work in progress.

## Repository layout

| Folder      | What lives there                                          |
| ----------- | --------------------------------------------------------- |
| `cmd/`      | Go entry points (command-line programs and the server)    |
| `internal/` | Go packages: Bedrock client and triage logic              |
| `web/`      | React + TypeScript review dashboard (see `web/README.md`) |
| `docs/`     | API contract between the backend and the dashboard        |
