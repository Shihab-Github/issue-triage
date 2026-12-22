package dataset

import (
	"bufio"
	"encoding/json"
	"fmt"
	"os"

	"github.com/shihab-github/issue-triage/internal/triage"
)

// Example is one labeled issue in the evaluation dataset.
type Example struct {
	Number      int          `json:"number"`
	URL         string       `json:"url"`
	Title       string       `json:"title"`
	Body        string       `json:"body"`
	Label       triage.Label `json:"label"`
	SourceLabel string       `json:"source_label"`
	Reviewed    bool         `json:"reviewed"`
}

// WriteJSONL writes one JSON object per line to the file at path.
func WriteJSONL(path string, examples []Example) error {
	file, err := os.Create(path)
	if err != nil {
		return fmt.Errorf("create %s: %w", path, err)
	}
	defer file.Close()

	writer := bufio.NewWriter(file)

	encoder := json.NewEncoder(writer)
	encoder.SetEscapeHTML(false)

	for _, example := range examples {
		err := encoder.Encode(example)
		if err != nil {
			return fmt.Errorf("encode issue %d: %w", example.Number, err)
		}
	}

	err = writer.Flush()
	if err != nil {
		return fmt.Errorf("flush %s: %w", path, err)
	}

	return nil
}
