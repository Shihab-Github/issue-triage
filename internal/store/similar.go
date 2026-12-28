package store

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"strings"

	"github.com/shihab-github/issue-triage/internal/embedding"
)

// saveEmbeddingSQL writes the vector of one issue.
// $1::vector tells Postgres to read the text "[0.1,0.2,...]" as a vector.
const saveEmbeddingSQL = `
UPDATE issues
SET embedding = $1::vector
WHERE repository = $2 AND number = $3`

// findSimilarSQL returns the issues whose vectors are closest to $1.
//
// <=> is pgvector's cosine distance: 0 for the same direction, 2 for opposite.
// 1 - distance is the cosine similarity, which is the number the program
// uses. Ordering by distance, smallest first, puts the most similar issue first.
// The issue itself is left out, or it would always be its own best match.
const findSimilarSQL = `
SELECT repository, number, title, 1 - (embedding <=> $1::vector) AS similarity
FROM issues
WHERE repository = $2
  AND NOT (number = $3)
  AND embedding IS NOT NULL
ORDER BY embedding <=> $1::vector
LIMIT $4`

// SimilarIssue is an earlier issue that looks like the one that was searched for.
type SimilarIssue struct {
	Repository string
	Number     int
	Title      string

	// Similarity is the cosine similarity: 1 means the same direction.
	Similarity float64
}

// SaveEmbedding stores the vector of an issue that is already saved.
func (s *Store) SaveEmbedding(ctx context.Context, repository string, number int, vector []float32) error {
	if len(vector) != embedding.Dimensions {
		return fmt.Errorf("expected a vector of %d numbers, got %d", embedding.Dimensions, len(vector))
	}

	ctx, cancel := context.WithTimeout(ctx, writeTimeout)
	defer cancel()

	result, err := s.pool.Exec(ctx, saveEmbeddingSQL, vectorLiteral(vector), repository, number)
	if err != nil {
		return fmt.Errorf("save embedding for %s#%d: %w", repository, number, err)
	}

	if result.RowsAffected() == 0 {
		return fmt.Errorf("save embedding: issue %s#%d is not stored", repository, number)
	}
	return nil
}

// FindSimilar returns up to limit earlier issues of the same repository that
// look like the given vector, most similar first. The issue with the given
// number is never part of the answer.
func (s *Store) FindSimilar(ctx context.Context, repository string, number int, vector []float32, limit int) ([]SimilarIssue, error) {
	if len(vector) != embedding.Dimensions {
		return nil, fmt.Errorf("expected a vector of %d numbers, got %d", embedding.Dimensions, len(vector))
	}
	if limit <= 0 {
		return nil, errors.New("limit must be at least 1")
	}

	ctx, cancel := context.WithTimeout(ctx, writeTimeout)
	defer cancel()

	rows, err := s.pool.Query(ctx, findSimilarSQL, vectorLiteral(vector), repository, number, limit)
	if err != nil {
		return nil, fmt.Errorf("search similar issues: %w", err)
	}
	defer rows.Close()

	var found []SimilarIssue

	for rows.Next() {
		var issue SimilarIssue

		err = rows.Scan(&issue.Repository, &issue.Number, &issue.Title, &issue.Similarity)
		if err != nil {
			return nil, fmt.Errorf("read similar issue: %w", err)
		}
		found = append(found, issue)
	}

	err = rows.Err()
	if err != nil {
		return nil, fmt.Errorf("read similar issues: %w", err)
	}
	return found, nil
}

// vectorLiteral writes a vector the way pgvector reads it: "[0.1,0.2,0.3]".
func vectorLiteral(vector []float32) string {
	var builder strings.Builder

	builder.WriteString("[")
	for position, value := range vector {
		if position > 0 {
			builder.WriteString(",")
		}
		builder.WriteString(strconv.FormatFloat(float64(value), 'f', -1, 32))
	}
	builder.WriteString("]")

	return builder.String()
}
