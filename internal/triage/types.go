package triage

import "fmt"

// Issue is one GitHub issue that we want to triage.
type Issue struct {
	Number int
	Title  string
	Body   string
}

// Label is the category the model assigns to an issue.
type Label string

const (
	LabelBug      Label = "bug"
	LabelFeature  Label = "feature"
	LabelQuestion Label = "question"
)

// Classification is the structured answer we expect from the model.
type Classification struct {
	Label      Label   `json:"label"`
	Confidence float64 `json:"confidence"`
	Reason     string  `json:"reason"`
}

// IsValidLabel reports whether a label is one of the labels we allow.
func IsValidLabel(label Label) bool {
	if label == LabelBug {
		return true
	}
	if label == LabelFeature {
		return true
	}
	if label == LabelQuestion {
		return true
	}
	return false
}

// Validate checks that the model's answer is usable.
func (c Classification) Validate() error {
	if !IsValidLabel(c.Label) {
		return fmt.Errorf("invalid label %q", c.Label)
	}
	if c.Confidence < 0 || c.Confidence > 1 {
		return fmt.Errorf("confidence %f is outside the range 0 to 1", c.Confidence)
	}
	return nil
}
