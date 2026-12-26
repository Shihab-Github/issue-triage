package eval

import (
	"github.com/shihab-github/issue-triage/internal/triage"
)

// Labels lists the classes in the order we always print them.
var Labels = []triage.Label{
	triage.LabelBug,
	triage.LabelFeature,
	triage.LabelQuestion,
}

// ClassStats counts what happened for one class.
type ClassStats struct {
	Label     triage.Label
	Actual    int // issues that really belong to this class
	Predicted int // times the model chose this class
	Correct   int // times the model chose it and was right
}

// ConfidenceBucket groups answers by how sure the model said it was.
type ConfidenceBucket struct {
	Name    string
	Count   int
	Correct int
}

// Report is the summary of one evaluation run.
type Report struct {
	Total              int
	Failed             int
	Correct            int
	AmbiguousTotal     int
	UnambiguousTotal   int
	UnambiguousCorrect int

	Classes   []ClassStats
	Confusion map[triage.Label]map[triage.Label]int
	Buckets   []ConfidenceBucket

	InputTokens  int
	OutputTokens int

	Mistakes []Prediction
	Failures []Prediction
}

// Summarize turns the list of answers into a report.
func Summarize(predictions []Prediction) Report {
	report := Report{
		Confusion: map[triage.Label]map[triage.Label]int{},
		Buckets: []ConfidenceBucket{
			{Name: "0.90 and above"},
			{Name: "0.70 to 0.89"},
			{Name: "below 0.70"},
		},
	}

	statsByLabel := map[triage.Label]*ClassStats{}
	for _, label := range Labels {
		statsByLabel[label] = &ClassStats{Label: label}
		report.Confusion[label] = map[triage.Label]int{}
	}

	for _, prediction := range predictions {
		report.Total = report.Total + 1
		report.InputTokens = report.InputTokens + prediction.InputTokens
		report.OutputTokens = report.OutputTokens + prediction.OutputTokens

		if prediction.Ambiguous {
			report.AmbiguousTotal = report.AmbiguousTotal + 1
		} else {
			report.UnambiguousTotal = report.UnambiguousTotal + 1
		}

		actualStats, actualKnown := statsByLabel[prediction.Actual]
		if actualKnown {
			actualStats.Actual = actualStats.Actual + 1
		}

		// A failed call counts as a wrong answer, and is also listed on its own.
		if prediction.Failed() {
			report.Failed = report.Failed + 1
			report.Failures = append(report.Failures, prediction)
			continue
		}

		if actualKnown {
			// Step 1: get the row for the real label (an inner map).
			row := report.Confusion[prediction.Actual]

			// Step 2: read the current count in the cell for the model's answer.
			// A cell that was never counted reads as 0.
			currentCount := row[prediction.Predicted]

			// Step 3: add one, and write it back into the same cell.
			newCount := currentCount + 1
			row[prediction.Predicted] = newCount
		}

		predictedStats, predictedKnown := statsByLabel[prediction.Predicted]
		if predictedKnown {
			predictedStats.Predicted = predictedStats.Predicted + 1
		}

		if prediction.Correct() {
			report.Correct = report.Correct + 1

			if !prediction.Ambiguous {
				report.UnambiguousCorrect = report.UnambiguousCorrect + 1
			}
			if actualKnown {
				actualStats.Correct = actualStats.Correct + 1
			}
		} else {
			report.Mistakes = append(report.Mistakes, prediction)
		}

		position := bucketIndex(prediction.Confidence)
		bucket := &report.Buckets[position]
		bucket.Count = bucket.Count + 1
		if prediction.Correct() {
			bucket.Correct = bucket.Correct + 1
		}
	}

	for _, label := range Labels {
		scoreboard := statsByLabel[label]
		// *scoreboard copies the struct that the pointer points to.
		report.Classes = append(report.Classes, *scoreboard)
	}

	return report
}

// bucketIndex picks the confidence bucket for a confidence value.
func bucketIndex(confidence float64) int {
	if confidence >= 0.9 {
		return 0
	}
	if confidence >= 0.7 {
		return 1
	}
	return 2
}
