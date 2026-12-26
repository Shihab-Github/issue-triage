package main

import (
	"bufio"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"strings"

	"github.com/shihab-github/issue-triage/internal/dataset"
	"github.com/shihab-github/issue-triage/internal/textutil"
	"github.com/shihab-github/issue-triage/internal/triage"
)

const menu = "[Enter] keep label  [b]ug  [f]eature  [q]uestion  [a]mbiguous  [s]kip  [x] save and quit > "

// outcome says what happened to one issue during review.
type outcome int

const (
	outcomeReviewed outcome = iota
	outcomeSkipped
	outcomeQuit
)

// sessionStats counts the decisions made in this run of the program.
type sessionStats struct {
	accepted  int
	changed   int
	ambiguous int
	skipped   int
}

func main() {
	err := run()
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
}

func run() error {
	filePath := flag.String("file", "data/issues.jsonl", "dataset file to review (edited in place)")
	bodyChars := flag.Int("body-chars", 1200, "how many characters of each issue body to show")
	all := flag.Bool("all", false, "also show issues that are already reviewed")
	flag.Parse()

	examples, err := dataset.ReadJSONL(*filePath)
	if err != nil {
		return fmt.Errorf("load dataset: %w", err)
	}

	// queue holds the positions (indexes) of the issues we still have to show.
	var queue []int
	for index, example := range examples {
		if example.Reviewed && !*all {
			continue
		}
		queue = append(queue, index)
	}

	if len(queue) == 0 {
		fmt.Println("nothing to review: every issue is already reviewed")
		return nil
	}

	fmt.Printf("%d issues to review. Progress is saved after every decision.\n", len(queue))

	input := bufio.NewReader(os.Stdin)
	stats := sessionStats{}

	for position, index := range queue {
		// A pointer to the slice element, so changes are written into the slice.
		example := &examples[index]

		printIssue(position+1, len(queue), *example, *bodyChars)

		result, err := reviewOne(input, example, &stats)
		if err != nil {
			return err
		}

		if result == outcomeQuit {
			break
		}
		if result == outcomeSkipped {
			continue
		}

		err = dataset.WriteJSONL(*filePath, examples)
		if err != nil {
			return fmt.Errorf("save progress: %w", err)
		}
	}

	printSummary(examples, stats)
	return nil
}

// reviewOne asks the reviewer what to do with one issue and applies the answer.
func reviewOne(input *bufio.Reader, example *dataset.Example, stats *sessionStats) (outcome, error) {
	for {
		rawAnswer, err := readLine(input, menu)
		if errors.Is(err, io.EOF) {
			return outcomeQuit, nil
		}
		if err != nil {
			return outcomeQuit, err
		}

		answer := strings.ToLower(rawAnswer)

		switch answer {
		case "":
			example.Reviewed = true
			stats.accepted++
			return outcomeReviewed, nil

		case "b", "f", "q":
			newLabel, _ := labelFromKey(answer)
			if newLabel == example.Label {
				stats.accepted++
			} else {
				stats.changed++
			}
			example.Label = newLabel
			example.Reviewed = true
			return outcomeReviewed, nil

		case "a":
			return markAmbiguous(input, example, stats)

		case "s":
			stats.skipped++
			return outcomeSkipped, nil

		case "x":
			return outcomeQuit, nil

		default:
			fmt.Println("  unknown key, try again")
		}
	}
}

// markAmbiguous records a best-guess label and an optional note.
func markAmbiguous(input *bufio.Reader, example *dataset.Example, stats *sessionStats) (outcome, error) {
	for {
		prompt := fmt.Sprintf("  best guess: [Enter] keep %s  [b]ug  [f]eature  [q]uestion > ", example.Label)

		rawAnswer, err := readLine(input, prompt)
		if errors.Is(err, io.EOF) {
			return outcomeQuit, nil
		}
		if err != nil {
			return outcomeQuit, err
		}

		answer := strings.ToLower(rawAnswer)
		if answer == "" {
			break
		}

		newLabel, ok := labelFromKey(answer)
		if !ok {
			fmt.Println("  unknown key, try again")
			continue
		}

		example.Label = newLabel
		break
	}

	note, err := readLine(input, "  short note, why is it ambiguous? (optional) > ")
	if errors.Is(err, io.EOF) {
		return outcomeQuit, nil
	}
	if err != nil {
		return outcomeQuit, err
	}

	example.Ambiguous = true
	example.Reviewed = true
	example.Note = note
	stats.ambiguous++

	return outcomeReviewed, nil
}

// labelFromKey converts a typed key into one of our labels.
func labelFromKey(key string) (triage.Label, bool) {
	switch key {
	case "b":
		return triage.LabelBug, true
	case "f":
		return triage.LabelFeature, true
	case "q":
		return triage.LabelQuestion, true
	}

	return "", false
}

// readLine prints the prompt and reads one line from the keyboard.
func readLine(input *bufio.Reader, prompt string) (string, error) {
	fmt.Print(prompt)

	line, err := input.ReadString('\n')
	if err != nil {
		if errors.Is(err, io.EOF) && line != "" {
			return strings.TrimSpace(line), nil
		}
		return "", err
	}

	return strings.TrimSpace(line), nil
}

// printIssue shows one issue on screen.
func printIssue(position int, total int, example dataset.Example, bodyChars int) {
	line := strings.Repeat("=", 78)
	thinLine := strings.Repeat("-", 78)

	fmt.Println()
	fmt.Println(line)
	fmt.Printf("Issue %d of %d   #%d   %s\n", position, total, example.Number, example.URL)
	fmt.Printf("Current label: %s   (repo label: %q)\n", example.Label, example.SourceLabel)
	fmt.Println(thinLine)
	fmt.Println("TITLE:", textutil.Sanitize(example.Title))
	fmt.Println()
	fmt.Println(truncateRunes(textutil.Sanitize(example.Body), bodyChars))
	fmt.Println(line)
}

// truncateRunes shortens text to at most limit characters.
func truncateRunes(text string, limit int) string {
	runes := []rune(text)
	if len(runes) <= limit {
		return text
	}

	hidden := len(runes) - limit
	shown := string(runes[:limit])

	return fmt.Sprintf("%s\n... [%d more characters not shown, open the URL to read all]", shown, hidden)
}

// printSummary shows what happened in this session.
func printSummary(examples []dataset.Example, stats sessionStats) {
	remaining := 0
	for _, example := range examples {
		if !example.Reviewed {
			remaining++
		}
	}

	fmt.Println()
	fmt.Println("Session summary")
	fmt.Printf("  kept the label        : %d\n", stats.accepted)
	fmt.Printf("  changed the label     : %d\n", stats.changed)
	fmt.Printf("  marked ambiguous      : %d\n", stats.ambiguous)
	fmt.Printf("  skipped               : %d\n", stats.skipped)
	fmt.Printf("  still to review       : %d\n", remaining)
}
