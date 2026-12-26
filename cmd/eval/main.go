package main

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"time"

	"github.com/shihab-github/issue-triage/internal/bedrock"
	"github.com/shihab-github/issue-triage/internal/dataset"
	"github.com/shihab-github/issue-triage/internal/eval"
	"github.com/shihab-github/issue-triage/internal/triage"
)

func main() {
	err := run()
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
}

func run() error {
	filePath := flag.String("file", "data/issues.jsonl", "reviewed dataset file")
	split := flag.String("split", "dev", "which part to evaluate: dev, test or all")
	limit := flag.Int("limit", 0, "evaluate only the first N issues (0 means all), handy for a cheap smoke test")
	region := flag.String("region", "eu-north-1", "AWS region")
	model := flag.String("model", "eu.anthropic.claude-haiku-4-5-20251001-v1:0", "Bedrock model or inference profile ID")
	callTimeout := flag.Duration("timeout", 30*time.Second, "time limit for each model call")
	priceIn := flag.Float64("price-in", 1.10, "USD per million input tokens (check the Bedrock console)")
	priceOut := flag.Float64("price-out", 5.50, "USD per million output tokens (check the Bedrock console)")
	outPath := flag.String("out", "", "optional file to save every prediction as JSON lines")
	flag.Parse()

	if *split != "dev" && *split != "test" && *split != "all" {
		return fmt.Errorf("-split must be dev, test or all, got %q", *split)
	}

	examples, err := dataset.ReadJSONL(*filePath)
	if err != nil {
		return fmt.Errorf("load dataset: %w", err)
	}

	selected, err := selectExamples(examples, *split, *limit)
	if err != nil {
		return err
	}

	ctx := context.Background()

	client, err := bedrock.NewClient(ctx, *region, *model)
	if err != nil {
		return fmt.Errorf("create bedrock client: %w", err)
	}

	classifier := triage.NewClassifier(client)

	fmt.Println("Evaluation")
	fmt.Printf("  model     : %s\n", *model)
	fmt.Printf("  prompt id : %s   (changes whenever the system prompt changes)\n", promptID())
	fmt.Printf("  split     : %s, %d issues\n", *split, len(selected))
	if *split == "test" || *split == "all" {
		fmt.Println("  note      : the test set is for final checks. If you tune the prompt against")
		fmt.Println("              these results, it stops being a test.")
	}
	fmt.Println()

	progress := func(done int, total int) {
		fmt.Fprintf(os.Stderr, "\r  classifying %d/%d", done, total)
	}

	predictions := eval.Run(ctx, classifier, selected, *callTimeout, progress)
	fmt.Fprintln(os.Stderr)
	fmt.Println()

	report := eval.Summarize(predictions)
	eval.Print(os.Stdout, report)
	printCost(report, *priceIn, *priceOut)

	if report.Failed > 0 {
		fmt.Println()
		fmt.Println("Some calls failed. If the errors mention throttling, wait a minute and run again.")
	}

	if *outPath != "" {
		err = writePredictions(*outPath, predictions)
		if err != nil {
			return fmt.Errorf("save predictions: %w", err)
		}
		fmt.Printf("\nsaved predictions to %s\n", *outPath)
	}

	return nil
}

// selectExamples picks the issues to evaluate.
func selectExamples(examples []dataset.Example, split string, limit int) ([]dataset.Example, error) {
	var selected []dataset.Example

	for _, example := range examples {
		if split != "all" && example.Split != split {
			continue
		}

		if !example.Reviewed {
			return nil, fmt.Errorf("issue #%d is not reviewed, so its label is not ground truth", example.Number)
		}

		selected = append(selected, example)
	}

	if len(selected) == 0 {
		return nil, fmt.Errorf("no issues in split %q: run cmd/split first, or use -split all", split)
	}

	if limit > 0 && limit < len(selected) {
		selected = selected[:limit]
	}

	return selected, nil
}

// promptID is a short fingerprint of the system prompt, so you can tell
// which version of the prompt produced which result.
func promptID() string {
	sum := sha256.Sum256([]byte(triage.SystemPrompt))
	return fmt.Sprintf("%x", sum)[:8]
}

// printCost shows the token usage and what it cost.
func printCost(report eval.Report, priceIn float64, priceOut float64) {
	cost := float64(report.InputTokens)/1_000_000*priceIn + float64(report.OutputTokens)/1_000_000*priceOut

	fmt.Println()
	fmt.Printf("Tokens: %d in, %d out\n", report.InputTokens, report.OutputTokens)
	fmt.Printf("Estimated cost: $%.4f for this run", cost)

	if report.Total > 0 {
		perThousand := cost / float64(report.Total) * 1000
		fmt.Printf("   (about $%.2f per 1,000 issues)", perThousand)
	}
	fmt.Println()
}

// writePredictions saves every prediction as one JSON object per line.
func writePredictions(path string, predictions []eval.Prediction) error {
	err := os.MkdirAll(filepath.Dir(path), 0o755)
	if err != nil {
		return fmt.Errorf("create directory for %s: %w", path, err)
	}

	file, err := os.Create(path)
	if err != nil {
		return fmt.Errorf("create %s: %w", path, err)
	}
	defer file.Close()

	encoder := json.NewEncoder(file)
	encoder.SetEscapeHTML(false)

	for _, prediction := range predictions {
		err := encoder.Encode(prediction)
		if err != nil {
			return fmt.Errorf("encode issue %d: %w", prediction.Number, err)
		}
	}

	return nil
}
