// Package store keeps issues in Postgres.
package store

import (
	"context"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/shihab-github/issue-triage/internal/webhook"
)

// insertIssueSQL stores one issue.
//
// ON CONFLICT DO NOTHING means: if a row with the same delivery id, or the
// same repository and number, already exists, skip the insert without an error.
// The values are passed as $1, $2, ... parameters and never glued into the
// text, so issue text can not change the meaning of the query (SQL injection).
const insertIssueSQL = `
INSERT INTO issues (delivery_id, repository, number, title, body, html_url)
VALUES ($1, $2, $3, $4, $5, $6)
ON CONFLICT DO NOTHING`

// writeTimeout is how long one insert may take before we give up.
const writeTimeout = 5 * time.Second

// Store reads and writes issues in Postgres.
type Store struct {
	pool   *pgxpool.Pool
	logger *slog.Logger
}

// Store must satisfy the interface that the webhook handler expects.
// This line fails to compile if the two ever drift apart.
var _ webhook.IssueReceiver = (*Store)(nil)

// New connects to Postgres and checks that the connection works.
func New(ctx context.Context, databaseURL string, logger *slog.Logger) (*Store, error) {
	if logger == nil {
		logger = slog.Default()
	}

	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		return nil, fmt.Errorf("create connection pool: %w", err)
	}

	// pgxpool.New does not connect yet. Ping makes a real round trip, so a wrong
	// address or password is reported at startup and not on the first webhook.
	err = pool.Ping(ctx)
	if err != nil {
		pool.Close()
		return nil, fmt.Errorf("connect to database: %w", err)
	}

	store := &Store{
		pool:   pool,
		logger: logger,
	}
	return store, nil
}

// Close releases all database connections.
func (s *Store) Close() {
	s.pool.Close()
}

// ReceiveIssue stores a new issue. Receiving the same delivery twice is not an
// error: the second call stores nothing and returns nil, so GitHub is told
// "accepted" and does not keep retrying.
func (s *Store) ReceiveIssue(ctx context.Context, deliveryID string, event webhook.IssueEvent) error {
	ctx, cancel := context.WithTimeout(ctx, writeTimeout)
	defer cancel()

	// Postgres text columns can not hold the NUL character (byte 0).
	// If one arrived, the insert would fail every time, and GitHub would
	// redeliver it forever. So it is removed before storing.
	title := removeNulBytes(event.Issue.Title)
	body := removeNulBytes(event.Issue.Body)

	result, err := s.pool.Exec(ctx, insertIssueSQL,
		deliveryID,
		event.Repository.FullName,
		event.Issue.Number,
		title,
		body,
		event.Issue.HTMLURL,
	)
	if err != nil {
		return fmt.Errorf("insert issue %s#%d: %w", event.Repository.FullName, event.Issue.Number, err)
	}

	rowsInserted := result.RowsAffected()
	if rowsInserted == 0 {
		s.logger.Info("duplicate delivery skipped",
			"delivery", deliveryID,
			"repository", event.Repository.FullName,
			"number", event.Issue.Number,
		)
		return nil
	}

	s.logger.Info("issue stored",
		"delivery", deliveryID,
		"repository", event.Repository.FullName,
		"number", event.Issue.Number,
		"title_length", len(title),
		"body_length", len(body),
	)
	return nil
}

func removeNulBytes(text string) string {
	return strings.ReplaceAll(text, "\x00", "")
}
