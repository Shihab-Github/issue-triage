// Command embedissues loads the evaluation dataset into Postgres and embeds every issue.
//
// It can be run again at any time. Issues that are stored already are skipped,
// and only issues without a vector are sent to the embedding model.
package main

import (
	"context"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"os"
	"time"

	"github.com/shihab-github/issue-triage/internal/bedrock"
	"github.com/shihab-github/issue-triage/internal/dataset"
	"github.com/shihab-github/issue-triage/internal/embedding"
	"github.com/shihab-github/issue-triage/internal/store"
	"github.com/shihab-github/issue-triage/internal/webhook"
)

func main() {
	err := run()
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
}

func run() error {
	filePath := flag.String("file", "data/issues.jsonl", "dataset file to load")
	repository := flag.String("repo", "chartjs/Chart.js", "repository the issues belong to")
	region := flag.String("region", "eu-north-1", "AWS region")
	model := flag.String("model", embedding.DefaultModelID, "embedding model id")
	limit := flag.Int("limit", 1000, "most issues to embed in this run")
	flag.Parse()

	databaseURL := os.Getenv("DATABASE_URL")
	if databaseURL == "" {
		return fmt.Errorf("DATABASE_URL is not set")
	}

	examples, err := dataset.ReadJSONL(*filePath)
	if err != nil {
		return fmt.Errorf("load dataset: %w", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Minute)
	defer cancel()

	quietLogger := slog.New(slog.NewTextHandler(io.Discard, nil))

	issueStore, err := store.New(ctx, databaseURL, quietLogger)
	if err != nil {
		return fmt.Errorf("open store: %w", err)
	}
	defer issueStore.Close()

	embedder, err := bedrock.NewEmbedder(ctx, *region, *model)
	if err != nil {
		return err
	}

	// Step 1: save every issue. A fixed delivery id per issue makes this safe to repeat.
	for _, example := range examples {
		event := webhook.IssueEvent{
			Action: "opened",
			Issue: webhook.Issue{
				Number:  example.Number,
				Title:   example.Title,
				Body:    example.Body,
				HTMLURL: example.URL,
			},
			Repository: webhook.Repository{FullName: *repository},
		}

		deliveryID := fmt.Sprintf("dataset-%s-%d", *repository, example.Number)

		err = issueStore.ReceiveIssue(ctx, deliveryID, event)
		if err != nil {
			return fmt.Errorf("save issue #%d: %w", example.Number, err)
		}
	}
	fmt.Printf("saved %d issues (issues that were stored already were skipped)\n", len(examples))

	// Step 2: embed the issues that have no vector yet.
	pending, err := issueStore.ListWithoutEmbedding(ctx, *repository, *limit)
	if err != nil {
		return err
	}
	fmt.Printf("%d issues need an embedding\n", len(pending))

	embedded := 0
	failed := 0
	totalTokens := 0

	for position, issue := range pending {
		text := embedding.IssueText(issue.Title, issue.Body)

		result, err := embedder.Embed(ctx, text)
		if err != nil {
			// One failed call must not stop the run. The issue keeps an empty
			// vector, and the next run tries it again.
			failed = failed + 1
			fmt.Fprintf(os.Stderr, "issue #%d: %v\n", issue.Number, err)
			continue
		}

		err = issueStore.SaveEmbedding(ctx, *repository, issue.Number, result.Vector)
		if err != nil {
			return err
		}

		embedded = embedded + 1
		totalTokens = totalTokens + result.InputTokens

		if (position+1)%25 == 0 {
			fmt.Printf("  %d of %d done\n", position+1, len(pending))
		}
	}

	fmt.Printf("embedded %d, failed %d, %d input tokens in total\n", embedded, failed, totalTokens)
	return nil
}
