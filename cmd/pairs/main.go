// Command pairs prints the most similar pairs of issues in the database.
//
// It is a way to look at what the embeddings find, before deciding how
// similar two issues must be to count as duplicates.
package main

import (
	"context"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"os"
	"time"

	"github.com/shihab-github/issue-triage/internal/store"
	"github.com/shihab-github/issue-triage/internal/textutil"
)

func main() {
	err := run()
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
}

func run() error {
	repository := flag.String("repo", "chartjs/Chart.js", "repository to look at")
	top := flag.Int("top", 20, "how many pairs to print")
	flag.Parse()

	databaseURL := os.Getenv("DATABASE_URL")
	if databaseURL == "" {
		return fmt.Errorf("DATABASE_URL is not set")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	quietLogger := slog.New(slog.NewTextHandler(io.Discard, nil))

	issueStore, err := store.New(ctx, databaseURL, quietLogger)
	if err != nil {
		return fmt.Errorf("open store: %w", err)
	}
	defer issueStore.Close()

	pairs, err := issueStore.MostSimilarPairs(ctx, *repository, *top)
	if err != nil {
		return err
	}

	if len(pairs) == 0 {
		fmt.Println("no embedded issues found. Run cmd/embedissues first.")
		return nil
	}

	for _, pair := range pairs {
		fmt.Printf("%.3f  #%d  %s\n", pair.Similarity, pair.FirstNumber, shorten(pair.FirstTitle))
		fmt.Printf("       #%d  %s\n\n", pair.SecondNumber, shorten(pair.SecondTitle))
	}
	return nil
}

// shorten makes a title safe and short enough for one line of the terminal.
func shorten(title string) string {
	return textutil.Shorten(textutil.Sanitize(title), 80)
}
