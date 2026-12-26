package eval

import (
	"context"
	"time"

	"github.com/shihab-github/issue-triage/internal/dataset"
	"github.com/shihab-github/issue-triage/internal/triage"
)

// Classifier is what the evaluation needs: something that can label one issue.
// The real *triage.Classifier satisfies it, and so can a fake in tests.
type Classifier interface {
	Classify(ctx context.Context, issue triage.Issue) (triage.Result, error)
}

// Prediction is the model's answer for one issue, next to your label.
type Prediction struct {
	Number       int          `json:"number"`
	Title        string       `json:"title"`
	Actual       triage.Label `json:"actual"`
	Predicted    triage.Label `json:"predicted"`
	Confidence   float64      `json:"confidence"`
	Reason       string       `json:"reason"`
	Ambiguous    bool         `json:"ambiguous"`
	Error        string       `json:"error"`
	InputTokens  int          `json:"input_tokens"`
	OutputTokens int          `json:"output_tokens"`
}

// Failed reports whether the model call or its parsing failed.
func (p Prediction) Failed() bool {
	return p.Error != ""
}

// Correct reports whether the model gave the same label as you did.
func (p Prediction) Correct() bool {
	if p.Failed() {
		return false
	}
	return p.Predicted == p.Actual
}

// Run classifies every example, one after another, and returns the answers.
// progress is called after each example and may be nil.
func Run(
	ctx context.Context,
	classifier Classifier,
	examples []dataset.Example,
	callTimeout time.Duration,
	progress func(done int, total int),
) []Prediction {
	predictions := make([]Prediction, 0, len(examples))

	for index, example := range examples {
		prediction := classifyOne(ctx, classifier, example, callTimeout)
		predictions = append(predictions, prediction)

		if progress != nil {
			progress(index+1, len(examples))
		}
	}

	return predictions
}

// classifyOne asks the classifier about one example. A failure is recorded
// in the prediction and does not stop the whole run.
func classifyOne(
	ctx context.Context,
	classifier Classifier,
	example dataset.Example,
	callTimeout time.Duration,
) Prediction {
	prediction := Prediction{
		Number:    example.Number,
		Title:     example.Title,
		Actual:    example.Label,
		Ambiguous: example.Ambiguous,
	}

	callContext, cancel := context.WithTimeout(ctx, callTimeout)
	defer cancel()

	issue := triage.Issue{
		Number: example.Number,
		Title:  example.Title,
		Body:   example.Body,
	}

	result, err := classifier.Classify(callContext, issue)
	if err != nil {
		prediction.Error = err.Error()
		return prediction
	}

	prediction.Predicted = result.Classification.Label
	prediction.Confidence = result.Classification.Confidence
	prediction.Reason = result.Classification.Reason
	prediction.InputTokens = result.InputTokens
	prediction.OutputTokens = result.OutputTokens

	return prediction
}
