package main

import "testing"

func TestPrecisionAt(t *testing.T) {
	pairs := []scoredPair{
		{keyEntry: keyEntry{ID: "P1", Similarity: 0.90}, Label: "d"},
		{keyEntry: keyEntry{ID: "P2", Similarity: 0.80}, Label: "r"},
		{keyEntry: keyEntry{ID: "P3", Similarity: 0.70}, Label: "x"},
		{keyEntry: keyEntry{ID: "P4", Similarity: 0.60}, Label: "d"},
	}

	result := precisionAt(pairs, 0.70)
	if result.Suggested != 3 {
		t.Errorf("suggested = %d, want 3", result.Suggested)
	}
	if result.Duplicates != 1 {
		t.Errorf("duplicates = %d, want 1", result.Duplicates)
	}
	if result.DuplicateOrClose != 2 {
		t.Errorf("duplicate or close = %d, want 2", result.DuplicateOrClose)
	}
}

func TestPrecisionAtIncludesTheCutoffItself(t *testing.T) {
	pairs := []scoredPair{
		{keyEntry: keyEntry{ID: "P1", Similarity: 0.62}, Label: "d"},
	}
	result := precisionAt(pairs, 0.62)
	if result.Suggested != 1 {
		t.Errorf("a pair exactly at the cut-off must be suggested, got %d", result.Suggested)
	}
}

func TestPrecisionAtWithNothingAboveTheCutoff(t *testing.T) {
	pairs := []scoredPair{
		{keyEntry: keyEntry{ID: "P1", Similarity: 0.40}, Label: "d"},
	}
	result := precisionAt(pairs, 0.90)
	if result.Suggested != 0 {
		t.Errorf("suggested = %d, want 0", result.Suggested)
	}
}
