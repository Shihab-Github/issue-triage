package dataset

import (
	"bufio"
	"encoding/json"
	"errors"
	"fmt"
	"io"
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
	Ambiguous   bool         `json:"ambiguous"`
	Note        string       `json:"note"`
	Split       string       `json:"split"`
}

// The two parts of the dataset. We tune the prompt on dev and
// only check the result on test.
const (
	SplitDev  = "dev"
	SplitTest = "test"
)

// ReadJSONL reads every example from the JSONL file at path.
func ReadJSONL(path string) ([]Example, error) {
	file, err := os.Open(path)
	if err != nil {
		return nil, fmt.Errorf("open %s: %w", path, err)
	}
	defer file.Close()

	decoder := json.NewDecoder(bufio.NewReader(file))

	var examples []Example

	for {
		var example Example

		err := decoder.Decode(&example)
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return nil, fmt.Errorf("decode %s: %w", path, err)
		}

		examples = append(examples, example)
	}

	return examples, nil
}

// WriteJSONL writes one JSON object per line to the file at path.
//
// It writes to a temporary file first and then renames it over the real
// file, so a crash in the middle of a write can never leave a half-written
// dataset behind.
func WriteJSONL(path string, examples []Example) error {
	tempPath := path + ".tmp"

	err := writeFile(tempPath, examples)
	if err != nil {
		os.Remove(tempPath)
		return err
	}

	err = os.Rename(tempPath, path)
	if err != nil {
		return fmt.Errorf("replace %s: %w", path, err)
	}

	return nil
}

// writeFile writes all examples to a new file at path.
func writeFile(path string, examples []Example) error {
	file, err := os.Create(path)
	if err != nil {
		return fmt.Errorf("create %s: %w", path, err)
	}

	writer := bufio.NewWriter(file)

	encoder := json.NewEncoder(writer)
	encoder.SetEscapeHTML(false)

	for _, example := range examples {
		err := encoder.Encode(example)
		if err != nil {
			file.Close()
			return fmt.Errorf("encode issue %d: %w", example.Number, err)
		}
	}

	err = writer.Flush()
	if err != nil {
		file.Close()
		return fmt.Errorf("flush %s: %w", path, err)
	}

	err = file.Sync()
	if err != nil {
		file.Close()
		return fmt.Errorf("sync %s: %w", path, err)
	}

	err = file.Close()
	if err != nil {
		return fmt.Errorf("close %s: %w", path, err)
	}

	return nil
}
