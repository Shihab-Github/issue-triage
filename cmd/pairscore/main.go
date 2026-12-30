// Command pairscore measures how well the embedding similarity score
// separates real duplicates from other issue pairs.
//
// It joins two files:
//   - results/pair-key.json   the similarity score of every reviewed pair
//   - docs/eval/pair-labels.csv   the label given to every pair
//     d = duplicate, r = related, x = different
//
// It prints how the labels are spread, the similarity range of each label,
// and the precision you would get for several cut-off values.
package main

import (
	"encoding/csv"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"os"
	"sort"
)

// keyEntry is one row of the key file written by cmd/pairsheet.
type keyEntry struct {
	ID         string  `json:"id"`
	First      int     `json:"first"`
	Second     int     `json:"second"`
	Similarity float64 `json:"similarity"`
	Rank       int     `json:"rank"`
	Group      string  `json:"group"`
}

// scoredPair is a key entry together with its label.
type scoredPair struct {
	keyEntry
	Label string
}

// cutoffResult describes what happens if we suggest every pair whose
// similarity is at or above the cut-off.
type cutoffResult struct {
	Cutoff           float64
	Suggested        int
	Duplicates       int
	DuplicateOrClose int
}

func main() {
	keyPath := flag.String("key", "results/pair-key.json", "key file written by cmd/pairsheet")
	labelsPath := flag.String("labels", "docs/eval/pair-labels.csv", "labels file")
	useSecondPass := flag.Bool("second-pass", false, "use the second_pass label where one exists")
	flag.Parse()

	pairs, err := loadPairs(*keyPath, *labelsPath, *useSecondPass)
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}

	printLabelCounts(pairs)
	printSimilarityRanges(pairs)
	printDuplicates(pairs)
	printCutoffTable(pairs)
}

func loadPairs(keyPath, labelsPath string, useSecondPass bool) ([]scoredPair, error) {
	entries, err := readKey(keyPath)
	if err != nil {
		return nil, err
	}
	labels, err := readLabels(labelsPath, useSecondPass)
	if err != nil {
		return nil, err
	}

	var pairs []scoredPair
	for _, entry := range entries {
		label, found := labels[entry.ID]
		if !found {
			return nil, fmt.Errorf("pair %s has no label", entry.ID)
		}
		pairs = append(pairs, scoredPair{keyEntry: entry, Label: label})
	}
	return pairs, nil
}

func readKey(path string) ([]keyEntry, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("read key: %w", err)
	}
	var entries []keyEntry
	if err := json.Unmarshal(data, &entries); err != nil {
		return nil, fmt.Errorf("parse key: %w", err)
	}
	if len(entries) == 0 {
		return nil, errors.New("key file has no entries")
	}
	return entries, nil
}

func readLabels(path string, useSecondPass bool) (map[string]string, error) {
	file, err := os.Open(path)
	if err != nil {
		return nil, fmt.Errorf("open labels: %w", err)
	}
	defer file.Close()

	records, err := csv.NewReader(file).ReadAll()
	if err != nil {
		return nil, fmt.Errorf("read labels: %w", err)
	}
	if len(records) < 2 {
		return nil, errors.New("labels file has no rows")
	}

	columns := map[string]int{}
	for index, name := range records[0] {
		columns[name] = index
	}
	idColumn, hasID := columns["pair_id"]
	labelColumn, hasLabel := columns["label"]
	if !hasID || !hasLabel {
		return nil, errors.New("labels file needs the columns pair_id and label")
	}
	secondColumn, hasSecond := columns["second_pass"]

	labels := map[string]string{}
	for _, row := range records[1:] {
		id := row[idColumn]
		label := row[labelColumn]
		if useSecondPass && hasSecond && row[secondColumn] != "" {
			label = row[secondColumn]
		}
		if label != "d" && label != "r" && label != "x" {
			return nil, fmt.Errorf("pair %s has an unknown label %q", id, label)
		}
		labels[id] = label
	}
	return labels, nil
}

// precisionAt counts what we would suggest at one cut-off.
func precisionAt(pairs []scoredPair, cutoff float64) cutoffResult {
	result := cutoffResult{Cutoff: cutoff}
	for _, pair := range pairs {
		if pair.Similarity < cutoff {
			continue
		}
		result.Suggested++
		if pair.Label == "d" {
			result.Duplicates++
		}
		if pair.Label == "d" || pair.Label == "r" {
			result.DuplicateOrClose++
		}
	}
	return result
}

func printLabelCounts(pairs []scoredPair) {
	fmt.Printf("pairs reviewed: %d\n\n", len(pairs))
	fmt.Println("labels by group (top = highest similarity, control = random lower ranks)")
	for _, group := range []string{"top", "control"} {
		counts := map[string]int{}
		total := 0
		for _, pair := range pairs {
			if pair.Group == group {
				counts[pair.Label]++
				total++
			}
		}
		fmt.Printf("  %-8s n=%2d  d=%d  r=%d  x=%d\n", group, total, counts["d"], counts["r"], counts["x"])
	}
	fmt.Println()
}

func printSimilarityRanges(pairs []scoredPair) {
	fmt.Println("similarity range by label")
	for _, label := range []string{"d", "r", "x"} {
		var values []float64
		for _, pair := range pairs {
			if pair.Label == label {
				values = append(values, pair.Similarity)
			}
		}
		if len(values) == 0 {
			fmt.Printf("  %s: no pairs\n", label)
			continue
		}
		sort.Float64s(values)
		fmt.Printf("  %s: n=%2d  min=%.3f  max=%.3f\n", label, len(values), values[0], values[len(values)-1])
	}
	fmt.Println()
}

func printDuplicates(pairs []scoredPair) {
	var duplicates []scoredPair
	for _, pair := range pairs {
		if pair.Label == "d" {
			duplicates = append(duplicates, pair)
		}
	}
	sort.Slice(duplicates, func(i, j int) bool {
		return duplicates[i].Similarity > duplicates[j].Similarity
	})

	fmt.Println("pairs labeled duplicate (rank 1 = most similar of all pairs)")
	for _, pair := range duplicates {
		fmt.Printf("  %-4s #%d / #%d  similarity=%.3f  rank=%d  %s\n",
			pair.ID, pair.First, pair.Second, pair.Similarity, pair.Rank, pair.Group)
	}
	fmt.Println()
}

func printCutoffTable(pairs []scoredPair) {
	fmt.Println("precision if we suggest every pair at or above the cut-off")
	fmt.Println("cutoff  suggested  duplicates  duplicate+related  precision")
	for _, cutoff := range []float64{0.85, 0.80, 0.75, 0.70, 0.65, 0.62, 0.60, 0.55, 0.50} {
		result := precisionAt(pairs, cutoff)
		if result.Suggested == 0 {
			fmt.Printf("%.2f    %9d  %10d  %17d  n/a\n", cutoff, 0, 0, 0)
			continue
		}
		precision := float64(result.Duplicates) / float64(result.Suggested)
		fmt.Printf("%.2f    %9d  %10d  %17d  %.0f%%\n",
			cutoff, result.Suggested, result.Duplicates, result.DuplicateOrClose, precision*100)
	}
}
