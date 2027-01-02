# Phase 2 cheat sheet: webhook, Postgres, embeddings

## The flow for one issue
1. GitHub sends a webhook. The handler verifies it and hands the issue to a receiver.
2. The store saves the issue (embedding column still empty).
3. Go sends the issue text to Bedrock (Titan V2). Bedrock returns 1,024 numbers.
4. `SaveEmbedding` writes the numbers into the row.
5. `FindSimilar` asks Postgres for the closest earlier issues in the same repository.
6. A maintainer decides. The AI only suggests.

## Webhook (internal/webhook)
- Order of checks: method, body size, signature, delivery id, event type, JSON, hand over.
- Signature: HMAC-SHA256 over the raw bytes, compared with `hmac.Equal` (constant time).
- Verify first, parse second. One generic 401 for every failure, real reason only in the log.
- Status codes: 405 wrong method, 413 too large, 401 bad signature, 400 bad request, 202 accepted or ignored, 500 our failure (GitHub may redeliver).
- GitHub expects a fast answer. That is why Phase 3 adds a queue.

## Interfaces and wiring
- `IssueReceiver` is a contract of methods. It names no type.
- Go types satisfy interfaces implicitly. The interface lives in the package that uses it.
- `var _ webhook.IssueReceiver = (*Store)(nil)` is a compile-time check.
- `main` is the composition root: it creates the store and passes it to the handler.
- Payoff: tests use a fake receiver, and a queue can replace the store later.
- An import is a package (a folder), not a file. A capital first letter means exported.

## Postgres (internal/store)
- Parameters ($1, $2...) instead of string concatenation prevent SQL injection.
- Idempotency: `UNIQUE(delivery_id)` plus `ON CONFLICT DO NOTHING`, then `RowsAffected() == 0` means already stored. Return success so GitHub stops retrying.
- Idempotency (same event twice) is not duplicate detection (two issues, same problem).
- Connection pool, `Ping` at startup, a timeout on every call.
- Remove NUL bytes: Postgres text cannot hold them.

## Embeddings and pgvector
- An embedding turns text into numbers. Similar meaning gives similar numbers.
- Titan V2: request has `inputText`, `dimensions: 1024`, `normalize: true`. Input length does not change the output size.
- Guards: `DecodeResponse` length check, a check before saving, and the column type `vector(1024)`.
- Changing the size or the model means a migration and re-embedding everything.
- `<=>` is cosine distance. Similarity = `1 - distance`. HNSW index = fast, approximate search.
- Save first, embed later, so a failed model call never loses an issue.
- Bedrock creates the numbers. Postgres stores them and compares them.
- `rows.Scan(&a, &b)` fills variables through pointers. `found = append(found, x)` must be assigned. Always `defer rows.Close()` and check `rows.Err()`.

## Duplicate detection results (50 pairs labeled by Claude, not a human)
- Real duplicates rank at the top (all 6 in the top 14 of about 10,400 pairs).
- No cut-off is better than about 50% precise. The score measures topic, not "same problem".
- Decision: at most 3 candidates, similarity at least 0.62, score shown, a human decides.
- Limits: 6 duplicates, one repository, 145 issues, one labeler (a language model).

## Phrases for interviews
- "The AI proposes, a human approves."
- "I chose the threshold by measuring it, and I can tell you the limits of that measurement."
- "Idempotency key: the delivery id. Duplicate detection: embeddings."
