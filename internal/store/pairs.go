package store

import (
	"context"
	"errors"
	"fmt"
)

// listWithoutEmbeddingSQL finds issues that are saved but not embedded yet.
const listWithoutEmbeddingSQL = `
SELECT number, title, body
FROM issues
WHERE repository = $1 AND embedding IS NULL
ORDER BY id
LIMIT $2`

// mostSimilarPairsSQL compares every issue of a repository with every other one.
//
// a.number < b.number makes each pair appear once, and never an issue with itself.
// With a few hundred issues this is fast without help from the index.
const mostSimilarPairsSQL = `
SELECT a.number, a.title, b.number, b.title, 1 - (a.embedding <=> b.embedding) AS similarity
FROM issues a
JOIN issues b ON a.repository = b.repository AND a.number < b.number
WHERE a.repository = $1
  AND a.embedding IS NOT NULL
  AND b.embedding IS NOT NULL
ORDER BY a.embedding <=> b.embedding
LIMIT $2`

// PendingIssue is a saved issue that still needs its embedding.
type PendingIssue struct {
	Number int
	Title  string
	Body   string
}

// SimilarPair is two issues of the same repository and how alike they are.
type SimilarPair struct {
	FirstNumber  int
	FirstTitle   string
	SecondNumber int
	SecondTitle  string
	Similarity   float64
}

// ListWithoutEmbedding returns up to limit issues of a repository that have no vector yet.
func (s *Store) ListWithoutEmbedding(ctx context.Context, repository string, limit int) ([]PendingIssue, error) {
	if limit <= 0 {
		return nil, errors.New("limit must be at least 1")
	}

	ctx, cancel := context.WithTimeout(ctx, writeTimeout)
	defer cancel()

	rows, err := s.pool.Query(ctx, listWithoutEmbeddingSQL, repository, limit)
	if err != nil {
		return nil, fmt.Errorf("list issues without embedding: %w", err)
	}
	defer rows.Close()

	var pending []PendingIssue

	for rows.Next() {
		var issue PendingIssue

		err = rows.Scan(&issue.Number, &issue.Title, &issue.Body)
		if err != nil {
			return nil, fmt.Errorf("read pending issue: %w", err)
		}
		pending = append(pending, issue)
	}

	err = rows.Err()
	if err != nil {
		return nil, fmt.Errorf("read pending issues: %w", err)
	}
	return pending, nil
}

// MostSimilarPairs returns the limit most similar pairs of embedded issues in a repository.
func (s *Store) MostSimilarPairs(ctx context.Context, repository string, limit int) ([]SimilarPair, error) {
	if limit <= 0 {
		return nil, errors.New("limit must be at least 1")
	}

	ctx, cancel := context.WithTimeout(ctx, writeTimeout)
	defer cancel()

	rows, err := s.pool.Query(ctx, mostSimilarPairsSQL, repository, limit)
	if err != nil {
		return nil, fmt.Errorf("search similar pairs: %w", err)
	}
	defer rows.Close()

	var pairs []SimilarPair

	for rows.Next() {
		var pair SimilarPair

		err = rows.Scan(&pair.FirstNumber, &pair.FirstTitle, &pair.SecondNumber, &pair.SecondTitle, &pair.Similarity)
		if err != nil {
			return nil, fmt.Errorf("read similar pair: %w", err)
		}
		pairs = append(pairs, pair)
	}

	err = rows.Err()
	if err != nil {
		return nil, fmt.Errorf("read similar pairs: %w", err)
	}
	return pairs, nil
}
