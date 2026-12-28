package store

import (
	"context"
	"testing"
)

func TestListWithoutEmbeddingReturnsOnlyIssuesWithoutAVector(t *testing.T) {
	store, repository := newTestStore(t)

	saveIssueWithVector(t, store, repository, 1, unitVector(0))

	err := store.ReceiveIssue(context.Background(), repository+"-no-vector", makeEvent(repository, 2))
	if err != nil {
		t.Fatalf("save: %v", err)
	}

	pending, err := store.ListWithoutEmbedding(context.Background(), repository, 10)
	if err != nil {
		t.Fatalf("list: %v", err)
	}

	if len(pending) != 1 || pending[0].Number != 2 {
		t.Fatalf("expected only issue 2, got %+v", pending)
	}
	if pending[0].Title != "App crashes" || pending[0].Body != "It closes on save." {
		t.Errorf("the title and body must be returned, got %+v", pending[0])
	}
}

func TestListWithoutEmbeddingRespectsTheLimit(t *testing.T) {
	store, repository := newTestStore(t)

	for number := 1; number <= 3; number++ {
		deliveryID := repository + "-d" + string(rune('0'+number))

		err := store.ReceiveIssue(context.Background(), deliveryID, makeEvent(repository, number))
		if err != nil {
			t.Fatalf("save: %v", err)
		}
	}

	pending, err := store.ListWithoutEmbedding(context.Background(), repository, 2)
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	if len(pending) != 2 {
		t.Fatalf("expected 2, got %d", len(pending))
	}
}

func TestMostSimilarPairsListsEachPairOnceMostSimilarFirst(t *testing.T) {
	store, repository := newTestStore(t)

	saveIssueWithVector(t, store, repository, 1, unitVector(0))
	saveIssueWithVector(t, store, repository, 2, mixedVector(0, 1))
	saveIssueWithVector(t, store, repository, 3, unitVector(2))

	pairs, err := store.MostSimilarPairs(context.Background(), repository, 10)
	if err != nil {
		t.Fatalf("pairs: %v", err)
	}

	// Three issues make three pairs: (1,2), (1,3) and (2,3).
	if len(pairs) != 3 {
		t.Fatalf("expected 3 pairs, got %d", len(pairs))
	}

	best := pairs[0]
	if best.FirstNumber != 1 || best.SecondNumber != 2 {
		t.Errorf("expected the pair (1,2) first, got (%d,%d)", best.FirstNumber, best.SecondNumber)
	}
	if best.Similarity < 0.99 {
		t.Errorf("expected a similarity near 1, got %v", best.Similarity)
	}

	for _, pair := range pairs {
		if pair.FirstNumber >= pair.SecondNumber {
			t.Errorf("each pair should be listed once, smaller number first: %+v", pair)
		}
	}
}

func TestMostSimilarPairsSkipsIssuesWithoutAVector(t *testing.T) {
	store, repository := newTestStore(t)

	saveIssueWithVector(t, store, repository, 1, unitVector(0))

	err := store.ReceiveIssue(context.Background(), repository+"-no-vector", makeEvent(repository, 2))
	if err != nil {
		t.Fatalf("save: %v", err)
	}

	pairs, err := store.MostSimilarPairs(context.Background(), repository, 10)
	if err != nil {
		t.Fatalf("pairs: %v", err)
	}
	if len(pairs) != 0 {
		t.Fatalf("expected no pairs, got %d", len(pairs))
	}
}
