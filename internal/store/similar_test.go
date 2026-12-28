package store

import (
	"context"
	"strings"
	"testing"

	"github.com/shihab-github/issue-triage/internal/embedding"
)

// unitVector is a vector with a 1 at one position and 0 everywhere else.
// Two different unit vectors are perpendicular, so their similarity is 0.
func unitVector(position int) []float32 {
	vector := make([]float32, embedding.Dimensions)
	vector[position] = 1
	return vector
}

// mixedVector points mostly along one position and a little along another.
func mixedVector(main int, other int) []float32 {
	vector := make([]float32, embedding.Dimensions)
	vector[main] = 1
	vector[other] = 0.1
	return vector
}

func TestVectorLiteral(t *testing.T) {
	got := vectorLiteral([]float32{1, 0.5, -0.25})

	if got != "[1,0.5,-0.25]" {
		t.Errorf("unexpected literal %q", got)
	}
}

func TestVectorLiteralHasOneNumberPerEntry(t *testing.T) {
	got := vectorLiteral(unitVector(3))

	if strings.Count(got, ",") != embedding.Dimensions-1 {
		t.Errorf("expected %d commas, got %d", embedding.Dimensions-1, strings.Count(got, ","))
	}
}

// saveIssueWithVector stores an issue and its vector.
func saveIssueWithVector(t *testing.T, store *Store, repository string, number int, vector []float32) {
	t.Helper()
	ctx := context.Background()

	deliveryID := repository + "-delivery-" + strings.Repeat("x", number)

	err := store.ReceiveIssue(ctx, deliveryID, makeEvent(repository, number))
	if err != nil {
		t.Fatalf("save issue %d: %v", number, err)
	}

	err = store.SaveEmbedding(ctx, repository, number, vector)
	if err != nil {
		t.Fatalf("save embedding %d: %v", number, err)
	}
}

func TestFindSimilarReturnsNearestFirstAndSkipsItself(t *testing.T) {
	store, repository := newTestStore(t)

	saveIssueWithVector(t, store, repository, 1, unitVector(0))
	saveIssueWithVector(t, store, repository, 2, mixedVector(0, 1))
	saveIssueWithVector(t, store, repository, 3, unitVector(2))

	found, err := store.FindSimilar(context.Background(), repository, 1, unitVector(0), 5)
	if err != nil {
		t.Fatalf("find: %v", err)
	}

	if len(found) != 2 {
		t.Fatalf("expected 2 results, got %d", len(found))
	}
	if found[0].Number != 2 || found[1].Number != 3 {
		t.Errorf("expected issues 2 then 3, got %d then %d", found[0].Number, found[1].Number)
	}
	if found[0].Similarity < 0.99 {
		t.Errorf("issue 2 should be almost the same direction, got %v", found[0].Similarity)
	}
	if found[1].Similarity > 0.01 || found[1].Similarity < -0.01 {
		t.Errorf("issue 3 should be perpendicular, got %v", found[1].Similarity)
	}
}

func TestFindSimilarRespectsTheLimit(t *testing.T) {
	store, repository := newTestStore(t)

	saveIssueWithVector(t, store, repository, 1, unitVector(0))
	saveIssueWithVector(t, store, repository, 2, mixedVector(0, 1))
	saveIssueWithVector(t, store, repository, 3, mixedVector(0, 2))

	found, err := store.FindSimilar(context.Background(), repository, 1, unitVector(0), 1)
	if err != nil {
		t.Fatalf("find: %v", err)
	}
	if len(found) != 1 {
		t.Fatalf("expected 1 result, got %d", len(found))
	}
}

func TestFindSimilarIgnoresIssuesWithoutAVector(t *testing.T) {
	store, repository := newTestStore(t)

	saveIssueWithVector(t, store, repository, 1, unitVector(0))

	// Issue 2 is stored but not embedded yet.
	err := store.ReceiveIssue(context.Background(), repository+"-no-vector", makeEvent(repository, 2))
	if err != nil {
		t.Fatalf("save: %v", err)
	}

	found, err := store.FindSimilar(context.Background(), repository, 1, unitVector(0), 5)
	if err != nil {
		t.Fatalf("find: %v", err)
	}
	if len(found) != 0 {
		t.Fatalf("expected no results, got %d", len(found))
	}
}

func TestFindSimilarStaysInsideOneRepository(t *testing.T) {
	store, repository := newTestStore(t)
	otherRepository := repository + "-other"

	t.Cleanup(func() {
		_, _ = store.pool.Exec(context.Background(), "DELETE FROM issues WHERE repository = $1", otherRepository)
	})

	saveIssueWithVector(t, store, repository, 1, unitVector(0))
	saveIssueWithVector(t, store, otherRepository, 2, unitVector(0))

	found, err := store.FindSimilar(context.Background(), repository, 1, unitVector(0), 5)
	if err != nil {
		t.Fatalf("find: %v", err)
	}
	if len(found) != 0 {
		t.Fatalf("an issue of another repository must not be returned, got %d", len(found))
	}
}

func TestSaveEmbeddingFailsForAnIssueThatIsNotStored(t *testing.T) {
	store, repository := newTestStore(t)

	err := store.SaveEmbedding(context.Background(), repository, 99, unitVector(0))
	if err == nil {
		t.Fatal("expected an error")
	}
}

func TestSaveEmbeddingRejectsAVectorOfTheWrongLength(t *testing.T) {
	store, repository := newTestStore(t)

	err := store.SaveEmbedding(context.Background(), repository, 1, []float32{1, 2, 3})
	if err == nil {
		t.Fatal("expected an error")
	}
}

func TestFindSimilarRejectsABadLimit(t *testing.T) {
	store, repository := newTestStore(t)

	_, err := store.FindSimilar(context.Background(), repository, 1, unitVector(0), 0)
	if err == nil {
		t.Fatal("expected an error")
	}
}
