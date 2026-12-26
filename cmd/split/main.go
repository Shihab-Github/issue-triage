package main

import (
	"crypto/sha256"
	"flag"
	"fmt"
	"math"
	"os"
	"sort"

	"github.com/shihab-github/issue-triage/internal/dataset"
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
	filePath := flag.String("file", "data/issues.jsonl", "dataset file (edited in place)")
	testFraction := flag.Float64("test-fraction", 0.3, "share of each class that goes to the test set")
	seed := flag.String("seed", "issue-triage-v1", "text mixed into the hash that decides the split")
	force := flag.Bool("force", false, "assign a new split even if one already exists")
	flag.Parse()

	if *testFraction <= 0 || *testFraction >= 1 {
		return fmt.Errorf("-test-fraction must be between 0 and 1, got %v", *testFraction)
	}

	examples, err := dataset.ReadJSONL(*filePath)
	if err != nil {
		return fmt.Errorf("load dataset: %w", err)
	}

	for _, example := range examples {
		if !example.Reviewed {
			return fmt.Errorf("issue #%d is not reviewed yet: finish the review before splitting", example.Number)
		}

		if example.Split != "" && !*force {
			return fmt.Errorf("issue #%d already has a split (%q). Splitting again after tuning the prompt "+
				"would leak test data into dev. Pass -force only if you are sure", example.Number, example.Split)
		}
	}

	assignSplit(examples, *testFraction, *seed)

	for _, example := range examples {
		if example.Split == "" {
			return fmt.Errorf("issue #%d has the unexpected label %q and got no split", example.Number, example.Label)
		}
	}

	err = dataset.WriteJSONL(*filePath, examples)
	if err != nil {
		return fmt.Errorf("save dataset: %w", err)
	}

	printCounts(examples)
	return nil
}

// assignSplit puts a share of every class into the test set. The choice is
// decided by a hash of the issue number, so it looks random but is the same
// every time you run it.
func assignSplit(examples []dataset.Example, testFraction float64, seed string) {
	labels := []triage.Label{triage.LabelBug, triage.LabelFeature, triage.LabelQuestion}

	for _, label := range labels {
		var indexes []int
		for index, example := range examples {
			if example.Label == label {
				indexes = append(indexes, index)
			}
		}

		sort.Slice(indexes, func(a int, b int) bool {
			keyA := shuffleKey(seed, examples[indexes[a]].Number)
			keyB := shuffleKey(seed, examples[indexes[b]].Number)
			return keyA < keyB
		})

		testCount := int(math.Round(float64(len(indexes)) * testFraction))

		for position, index := range indexes {
			if position < testCount {
				examples[index].Split = dataset.SplitTest
			} else {
				examples[index].Split = dataset.SplitDev
			}
		}
	}
}

// shuffleKey turns a seed and an issue number into a fixed, evenly spread text key.
func shuffleKey(seed string, number int) string {
	sum := sha256.Sum256([]byte(fmt.Sprintf("%s:%d", seed, number)))
	return fmt.Sprintf("%x", sum)
}

// printCounts shows how many issues of each class ended up in each part.
func printCounts(examples []dataset.Example) {
	labels := []triage.Label{triage.LabelBug, triage.LabelFeature, triage.LabelQuestion}

	fmt.Printf("%-10s %6s %6s %6s\n", "class", "dev", "test", "total")

	totalDev := 0
	totalTest := 0

	for _, label := range labels {
		dev := 0
		test := 0

		for _, example := range examples {
			if example.Label != label {
				continue
			}
			if example.Split == dataset.SplitDev {
				dev++
			} else {
				test++
			}
		}

		fmt.Printf("%-10s %6d %6d %6d\n", label, dev, test, dev+test)
		totalDev += dev
		totalTest += test
	}

	fmt.Printf("%-10s %6d %6d %6d\n", "all", totalDev, totalTest, totalDev+totalTest)
}
