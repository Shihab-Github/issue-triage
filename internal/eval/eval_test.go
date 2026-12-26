package eval

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/shihab-github/issue-triage/internal/dataset"
	"github.com/shihab-github/issue-triage/internal/triage"
)

// fakeClassifier answers from a fixed table, so tests need no AWS and cost nothing.
type fakeClassifier struct {
	answers map[int]triage.Label
	failOn  map[int]bool
}

func (f fakeClassifier) Classify(ctx context.Context, issue triage.Issue) (triage.Result, error) {
	if f.failOn[issue.Number] {
		return triage.Result{}, errors.New("throttled")
	}

	result := triage.Result{
		Classification: triage.Classification{
			Label:      f.answers[issue.Number],
			Confidence: 0.9,
			Reason:     "because",
		},
		InputTokens:  100,
		OutputTokens: 20,
	}
	return result, nil
}

func TestRunRecordsAnswersAndFailures(t *testing.T) {
	examples := []dataset.Example{
		{Number: 1, Title: "a", Label: triage.LabelBug},
		{Number: 2, Title: "b", Label: triage.LabelFeature},
		{Number: 3, Title: "c", Label: triage.LabelQuestion},
	}

	classifier := fakeClassifier{
		answers: map[int]triage.Label{1: triage.LabelBug, 2: triage.LabelBug},
		failOn:  map[int]bool{3: true},
	}

	calls := 0
	progress := func(done int, total int) { calls++ }

	predictions := Run(context.Background(), classifier, examples, time.Second, progress)

	if len(predictions) != 3 || calls != 3 {
		t.Fatalf("expected 3 predictions and 3 progress calls, got %d and %d", len(predictions), calls)
	}
	if !predictions[0].Correct() {
		t.Error("issue 1 should be correct")
	}
	if predictions[1].Correct() || predictions[1].Failed() {
		t.Error("issue 2 should be wrong but not failed")
	}
	if !predictions[2].Failed() || predictions[2].Correct() {
		t.Error("issue 3 should be failed and not correct")
	}
}

func TestSummarize(t *testing.T) {
	predictions := []Prediction{
		{Number: 1, Actual: triage.LabelBug, Predicted: triage.LabelBug, Confidence: 0.95, InputTokens: 10, OutputTokens: 2},
		{Number: 2, Actual: triage.LabelBug, Predicted: triage.LabelFeature, Confidence: 0.90, InputTokens: 10, OutputTokens: 2},
		{Number: 3, Actual: triage.LabelFeature, Predicted: triage.LabelFeature, Confidence: 0.80, InputTokens: 10, OutputTokens: 2},
		{Number: 4, Actual: triage.LabelQuestion, Predicted: triage.LabelQuestion, Confidence: 0.60, InputTokens: 10, OutputTokens: 2},
		{Number: 5, Actual: triage.LabelQuestion, Predicted: triage.LabelBug, Confidence: 0.95, InputTokens: 10, OutputTokens: 2},
		{Number: 6, Actual: triage.LabelFeature, Error: "timeout", Ambiguous: true},
	}

	report := Summarize(predictions)

	if report.Total != 6 || report.Failed != 1 || report.Correct != 3 {
		t.Fatalf("total/failed/correct = %d/%d/%d, want 6/1/3", report.Total, report.Failed, report.Correct)
	}
	if report.InputTokens != 50 || report.OutputTokens != 10 {
		t.Errorf("tokens = %d/%d, want 50/10", report.InputTokens, report.OutputTokens)
	}
	if report.AmbiguousTotal != 1 || report.UnambiguousTotal != 5 || report.UnambiguousCorrect != 3 {
		t.Errorf("ambiguous counts wrong: %d %d %d", report.AmbiguousTotal, report.UnambiguousTotal, report.UnambiguousCorrect)
	}

	// Class counts. Rows are in the order bug, feature, question.
	want := []ClassStats{
		{Label: triage.LabelBug, Actual: 2, Predicted: 2, Correct: 1},
		{Label: triage.LabelFeature, Actual: 2, Predicted: 2, Correct: 1},
		{Label: triage.LabelQuestion, Actual: 2, Predicted: 1, Correct: 1},
	}
	for index, expected := range want {
		if report.Classes[index] != expected {
			t.Errorf("class %d = %+v, want %+v", index, report.Classes[index], expected)
		}
	}

	if report.Confusion[triage.LabelBug][triage.LabelFeature] != 1 {
		t.Error("expected one bug answered as feature")
	}
	if report.Confusion[triage.LabelQuestion][triage.LabelBug] != 1 {
		t.Error("expected one question answered as bug")
	}

	// Confidence buckets: high has #1, #2, #5. Medium has #3. Low has #4.
	if report.Buckets[0].Count != 3 || report.Buckets[0].Correct != 1 {
		t.Errorf("high bucket = %+v", report.Buckets[0])
	}
	if report.Buckets[1].Count != 1 || report.Buckets[1].Correct != 1 {
		t.Errorf("medium bucket = %+v", report.Buckets[1])
	}
	if report.Buckets[2].Count != 1 || report.Buckets[2].Correct != 1 {
		t.Errorf("low bucket = %+v", report.Buckets[2])
	}

	if len(report.Mistakes) != 2 || len(report.Failures) != 1 {
		t.Errorf("mistakes/failures = %d/%d, want 2/1", len(report.Mistakes), len(report.Failures))
	}
}

func TestFormatPercent(t *testing.T) {
	if got := formatPercent(1, 3); got != "33.3%" {
		t.Errorf("got %q", got)
	}
	if got := formatPercent(0, 0); got != "n/a" {
		t.Errorf("got %q", got)
	}
}
