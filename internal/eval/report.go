package eval

import (
	"fmt"
	"io"

	"github.com/shihab-github/issue-triage/internal/textutil"
)

// Print writes a readable version of the report to w.
func Print(w io.Writer, report Report) {
	fmt.Fprintf(w, "Accuracy: %s   (%d of %d correct, %d failed calls)\n",
		formatPercent(report.Correct, report.Total), report.Correct, report.Total, report.Failed)

	if report.AmbiguousTotal > 0 {
		fmt.Fprintf(w, "  without the %d ambiguous issues: %s\n",
			report.AmbiguousTotal, formatPercent(report.UnambiguousCorrect, report.UnambiguousTotal))
	}

	fmt.Fprintln(w)
	fmt.Fprintln(w, "Per class")
	fmt.Fprintln(w, "  recall = of the real issues of this class, how many the model found")
	fmt.Fprintln(w, "  precision = of the model's answers for this class, how many were right")
	fmt.Fprintf(w, "  %-10s %7s %10s %9s %10s\n", "class", "issues", "predicted", "recall", "precision")
	for _, stats := range report.Classes {
		fmt.Fprintf(w, "  %-10s %7d %10d %9s %10s\n",
			stats.Label, stats.Actual, stats.Predicted,
			formatPercent(stats.Correct, stats.Actual),
			formatPercent(stats.Correct, stats.Predicted))
	}

	fmt.Fprintln(w)
	fmt.Fprintln(w, "Confusion matrix (rows: your label, columns: the model's answer)")
	fmt.Fprintf(w, "  %-10s", "")
	for _, label := range Labels {
		fmt.Fprintf(w, " %9s", label)
	}
	fmt.Fprintln(w)
	for _, actual := range Labels {
		fmt.Fprintf(w, "  %-10s", actual)
		for _, predicted := range Labels {
			fmt.Fprintf(w, " %9d", report.Confusion[actual][predicted])
		}
		fmt.Fprintln(w)
	}

	fmt.Fprintln(w)
	fmt.Fprintln(w, "Does confidence mean anything? (accuracy by the model's stated confidence)")
	for _, bucket := range report.Buckets {
		fmt.Fprintf(w, "  %-16s %4d answers   accuracy %s\n",
			bucket.Name, bucket.Count, formatPercent(bucket.Correct, bucket.Count))
	}

	if len(report.Mistakes) > 0 {
		fmt.Fprintln(w)
		fmt.Fprintf(w, "Mistakes (%d)\n", len(report.Mistakes))
		for _, mistake := range report.Mistakes {
			fmt.Fprintf(w, "  #%d  you: %s   model: %s (confidence %.2f)\n",
				mistake.Number, mistake.Actual, mistake.Predicted, mistake.Confidence)
			fmt.Fprintf(w, "      %s\n", textutil.Shorten(textutil.Sanitize(mistake.Title), 90))
			fmt.Fprintf(w, "      model said: %s\n", textutil.Shorten(textutil.Sanitize(mistake.Reason), 160))
		}
	}

	if len(report.Failures) > 0 {
		fmt.Fprintln(w)
		fmt.Fprintf(w, "Failed calls (%d), showing at most 5\n", len(report.Failures))
		for index, failure := range report.Failures {
			if index == 5 {
				break
			}
			fmt.Fprintf(w, "  #%d  %s\n", failure.Number, textutil.Shorten(textutil.Sanitize(failure.Error), 200))
		}
	}
}

// formatPercent turns "part of whole" into text such as "82.2%".
func formatPercent(part int, whole int) string {
	if whole == 0 {
		return "n/a"
	}

	return fmt.Sprintf("%.1f%%", 100*float64(part)/float64(whole))
}
