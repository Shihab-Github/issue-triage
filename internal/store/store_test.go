package store

import (
	"context"
	"fmt"
	"io"
	"log/slog"
	"os"
	"testing"
	"time"

	"github.com/shihab-github/issue-triage/internal/webhook"
)

// These tests talk to a real Postgres. They are skipped unless TEST_DATABASE_URL is set:
//
//	export TEST_DATABASE_URL='postgres://triage:triage-local-dev@127.0.0.1:5432/triage'
//	go test ./internal/store -v
func newTestStore(t *testing.T) (*Store, string) {
	t.Helper()

	databaseURL := os.Getenv("TEST_DATABASE_URL")
	if databaseURL == "" {
		t.Skip("TEST_DATABASE_URL is not set")
	}

	logger := slog.New(slog.NewTextHandler(io.Discard, nil))

	store, err := New(context.Background(), databaseURL, logger)
	if err != nil {
		t.Fatalf("connect: %v", err)
	}

	// A repository name that is unique to this test run keeps tests apart
	// from each other and from real data.
	repository := fmt.Sprintf("test/%s-%d", t.Name(), time.Now().UnixNano())

	t.Cleanup(func() {
		_, _ = store.pool.Exec(context.Background(), "DELETE FROM issues WHERE repository = $1", repository)
		store.Close()
	})

	return store, repository
}

func countIssues(t *testing.T, store *Store, repository string) int {
	t.Helper()

	var count int
	err := store.pool.QueryRow(context.Background(),
		"SELECT count(*) FROM issues WHERE repository = $1", repository).Scan(&count)
	if err != nil {
		t.Fatalf("count issues: %v", err)
	}
	return count
}

func makeEvent(repository string, number int) webhook.IssueEvent {
	return webhook.IssueEvent{
		Action: "opened",
		Issue: webhook.Issue{
			Number:  number,
			Title:   "App crashes",
			Body:    "It closes on save.",
			HTMLURL: "https://example.test/issues/1",
		},
		Repository: webhook.Repository{FullName: repository},
	}
}

func TestReceiveIssueStoresOneRow(t *testing.T) {
	store, repository := newTestStore(t)

	err := store.ReceiveIssue(context.Background(), repository+"-d1", makeEvent(repository, 1))
	if err != nil {
		t.Fatalf("receive: %v", err)
	}

	if got := countIssues(t, store, repository); got != 1 {
		t.Fatalf("expected 1 row, got %d", got)
	}
}

func TestReceiveIssueIgnoresRepeatedDelivery(t *testing.T) {
	store, repository := newTestStore(t)
	event := makeEvent(repository, 1)

	for attempt := 0; attempt < 3; attempt++ {
		err := store.ReceiveIssue(context.Background(), repository+"-d1", event)
		if err != nil {
			t.Fatalf("attempt %d returned an error: %v", attempt, err)
		}
	}

	if got := countIssues(t, store, repository); got != 1 {
		t.Fatalf("expected 1 row after repeated delivery, got %d", got)
	}
}

func TestReceiveIssueIgnoresSameIssueWithNewDeliveryID(t *testing.T) {
	store, repository := newTestStore(t)
	event := makeEvent(repository, 1)

	_ = store.ReceiveIssue(context.Background(), repository+"-d1", event)

	err := store.ReceiveIssue(context.Background(), repository+"-d2", event)
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}

	if got := countIssues(t, store, repository); got != 1 {
		t.Fatalf("expected 1 row, got %d", got)
	}
}

func TestReceiveIssueStoresDifferentIssues(t *testing.T) {
	store, repository := newTestStore(t)

	_ = store.ReceiveIssue(context.Background(), repository+"-d1", makeEvent(repository, 1))
	_ = store.ReceiveIssue(context.Background(), repository+"-d2", makeEvent(repository, 2))

	if got := countIssues(t, store, repository); got != 2 {
		t.Fatalf("expected 2 rows, got %d", got)
	}
}

func TestReceiveIssueRemovesNulBytes(t *testing.T) {
	store, repository := newTestStore(t)

	event := makeEvent(repository, 1)
	event.Issue.Body = "before\x00after"

	err := store.ReceiveIssue(context.Background(), repository+"-d1", event)
	if err != nil {
		t.Fatalf("a NUL byte in the body must not cause an error: %v", err)
	}

	var body string
	err = store.pool.QueryRow(context.Background(),
		"SELECT body FROM issues WHERE repository = $1", repository).Scan(&body)
	if err != nil {
		t.Fatalf("read back: %v", err)
	}
	if body != "beforeafter" {
		t.Errorf("expected NUL removed, got %q", body)
	}
}

func TestReceiveIssueKeepsQuotesAsText(t *testing.T) {
	store, repository := newTestStore(t)

	event := makeEvent(repository, 1)
	event.Issue.Title = "x'); DROP TABLE issues; --"

	err := store.ReceiveIssue(context.Background(), repository+"-d1", event)
	if err != nil {
		t.Fatalf("receive: %v", err)
	}

	var title string
	err = store.pool.QueryRow(context.Background(),
		"SELECT title FROM issues WHERE repository = $1", repository).Scan(&title)
	if err != nil {
		t.Fatalf("the table must still exist: %v", err)
	}
	if title != event.Issue.Title {
		t.Errorf("title was changed: %q", title)
	}
}
