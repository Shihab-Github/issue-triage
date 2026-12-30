// Command pairsheet writes a blind review sheet of issue pairs.
//
// The sheet shows two issues at a time and never shows their similarity
// score. A second file, the key, holds the scores. A person labels every pair
// from the text alone, so the score can not influence the answer.
//
// Most pairs are taken from the top of the similarity ranking. A few control
// pairs are taken at random from further down, to find out whether real
// duplicates also hide where a high cutoff would never look.
package main

import (
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"math/rand"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/shihab-github/issue-triage/internal/dataset"
	"github.com/shihab-github/issue-triage/internal/store"
	"github.com/shihab-github/issue-triage/internal/textutil"
)

const (
	groupTop     = "top"
	groupControl = "control"

	// excerptLength is how many characters of an issue body the sheet shows.
	excerptLength = 600

	// poolSize is how many pairs, counted from the top, control pairs are drawn from.
	poolSize = 200
)

// keyEntry is one line of the key file.
type keyEntry struct {
	ID         string  `json:"id"`
	First      int     `json:"first"`
	Second     int     `json:"second"`
	Similarity float64 `json:"similarity"`
	Rank       int     `json:"rank"`
	Group      string  `json:"group"`
}

func main() {
	err := run()
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
}

func run() error {
	repository := flag.String("repo", "chartjs/Chart.js", "repository to take pairs from")
	datasetPath := flag.String("file", "data/issues.jsonl", "dataset file with the issue text")
	top := flag.Int("top", 40, "how many of the most similar pairs to include")
	controls := flag.Int("controls", 10, "how many random lower-ranked pairs to include")
	seed := flag.String("seed", "pair-sheet-v1", "text that decides the shuffle and the control pairs")
	sheetPath := flag.String("sheet", "results/pair-sheet.md", "where to write the review sheet")
	keyPath := flag.String("key", "results/pair-key.json", "where to write the key (it holds the scores)")
	force := flag.Bool("force", false, "overwrite an existing sheet or key")
	flag.Parse()

	if *top <= 0 || *controls < 0 {
		return fmt.Errorf("-top must be at least 1 and -controls can not be negative")
	}

	databaseURL := os.Getenv("DATABASE_URL")
	if databaseURL == "" {
		return fmt.Errorf("DATABASE_URL is not set")
	}

	// A sheet that people have already filled in must not be replaced by accident,
	// because the answers belong to exactly that sheet.
	for _, path := range []string{*sheetPath, *keyPath} {
		_, err := os.Stat(path)
		if err == nil && !*force {
			return fmt.Errorf("%s already exists. Pass -force only if nobody has answered the old sheet", path)
		}
	}

	examples, err := dataset.ReadJSONL(*datasetPath)
	if err != nil {
		return fmt.Errorf("load dataset: %w", err)
	}

	byNumber := make(map[int]dataset.Example)
	for _, example := range examples {
		byNumber[example.Number] = example
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	quietLogger := slog.New(slog.NewTextHandler(io.Discard, nil))

	issueStore, err := store.New(ctx, databaseURL, quietLogger)
	if err != nil {
		return fmt.Errorf("open store: %w", err)
	}
	defer issueStore.Close()

	pairs, err := issueStore.MostSimilarPairs(ctx, *repository, *top+poolSize)
	if err != nil {
		return err
	}
	if len(pairs) < *top {
		return fmt.Errorf("only %d pairs found, but -top is %d. Run cmd/embedissues first", len(pairs), *top)
	}

	random := newRandom(*seed)

	// Pairs are already ordered by similarity, so the position is the rank.
	var chosen []keyEntry

	for position := 0; position < *top; position++ {
		chosen = append(chosen, makeEntry(pairs[position].FirstNumber, pairs[position].SecondNumber, pairs[position].Similarity, position+1, groupTop))
	}

	lowerPairs := pairs[*top:]
	controlCount := *controls
	if controlCount > len(lowerPairs) {
		controlCount = len(lowerPairs)
	}

	for _, offset := range random.Perm(len(lowerPairs))[:controlCount] {
		pair := lowerPairs[offset]
		chosen = append(chosen, makeEntry(pair.FirstNumber, pair.SecondNumber, pair.Similarity, *top+offset+1, groupControl))
	}

	// Shuffle, so the position on the sheet says nothing about the rank.
	random.Shuffle(len(chosen), func(first int, second int) {
		chosen[first], chosen[second] = chosen[second], chosen[first]
	})

	for position := range chosen {
		chosen[position].ID = fmt.Sprintf("P%d", position+1)
	}

	var sheet strings.Builder
	writeHeader(&sheet, len(chosen))

	for _, entry := range chosen {
		first, foundFirst := byNumber[entry.First]
		second, foundSecond := byNumber[entry.Second]
		if !foundFirst || !foundSecond {
			return fmt.Errorf("pair %s: issue #%d or #%d is not in %s", entry.ID, entry.First, entry.Second, *datasetPath)
		}
		writePair(&sheet, entry.ID, first, second)
	}

	keyBytes, err := json.MarshalIndent(chosen, "", "  ")
	if err != nil {
		return fmt.Errorf("encode key: %w", err)
	}

	err = writeFile(*sheetPath, []byte(sheet.String()))
	if err != nil {
		return err
	}
	err = writeFile(*keyPath, keyBytes)
	if err != nil {
		return err
	}

	fmt.Printf("wrote %d pairs (%d from the top, %d controls)\n", len(chosen), *top, controlCount)
	fmt.Println("sheet:", *sheetPath)
	fmt.Println("key:  ", *keyPath, "(do not open it before you have answered)")
	return nil
}

// makeEntry puts the smaller issue number first, as the database query does.
func makeEntry(first int, second int, similarity float64, rank int, group string) keyEntry {
	return keyEntry{
		First:      first,
		Second:     second,
		Similarity: similarity,
		Rank:       rank,
		Group:      group,
	}
}

// newRandom makes a random generator that gives the same numbers for the same seed.
func newRandom(seed string) *rand.Rand {
	hash := sha256.Sum256([]byte(seed))
	number := int64(binary.BigEndian.Uint64(hash[:8]))
	return rand.New(rand.NewSource(number))
}

func writeFile(path string, content []byte) error {
	err := os.MkdirAll(filepath.Dir(path), 0o755)
	if err != nil {
		return fmt.Errorf("create folder for %s: %w", path, err)
	}

	err = os.WriteFile(path, content, 0o644)
	if err != nil {
		return fmt.Errorf("write %s: %w", path, err)
	}
	return nil
}

func writeHeader(sheet *strings.Builder, count int) {
	fmt.Fprintf(sheet, "# Pair review sheet (%d pairs)\n\n", count)
	sheet.WriteString("Read both issues of each pair. Judge from the text only.\n\n")
	sheet.WriteString("Answer with one letter per pair:\n\n")
	sheet.WriteString("- `d` duplicate: the same problem or request. Fixing one would fix the other, and a maintainer would close one as a duplicate of the other.\n")
	sheet.WriteString("- `r` related: the same area or feature, but a different problem or request.\n")
	sheet.WriteString("- `x` different: nothing much to do with each other.\n\n")
	sheet.WriteString("If you hesitate between two letters, give your best guess and add the other one in brackets, for example `P7 r (could be d)`.\n\n")
	sheet.WriteString("Answer format: `P1 d, P2 x, P3 r, ...`\n\n---\n\n")
}

func writePair(sheet *strings.Builder, id string, first dataset.Example, second dataset.Example) {
	fmt.Fprintf(sheet, "## %s\n\n", id)
	writeIssue(sheet, first)
	writeIssue(sheet, second)
	sheet.WriteString("---\n\n")
}

func writeIssue(sheet *strings.Builder, example dataset.Example) {
	title := textutil.Shorten(textutil.Sanitize(example.Title), 160)
	excerpt := textutil.Shorten(textutil.Sanitize(example.Body), excerptLength)

	fmt.Fprintf(sheet, "**#%d** %s\n\n", example.Number, title)
	if example.URL != "" {
		fmt.Fprintf(sheet, "<%s>\n\n", example.URL)
	}
	if excerpt == "" {
		sheet.WriteString("> (no description)\n\n")
		return
	}
	fmt.Fprintf(sheet, "> %s\n\n", excerpt)
}
