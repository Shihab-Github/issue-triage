// Command similar embeds two texts with Amazon Bedrock and prints how similar they are.
//
// It is a small tool for building a feeling for embeddings before they are
// used to find duplicate issues.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"os"
	"time"

	"github.com/shihab-github/issue-triage/internal/bedrock"
	"github.com/shihab-github/issue-triage/internal/embedding"
)

func main() {
	err := run()
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
}

func run() error {
	first := flag.String("a", "", "first text")
	second := flag.String("b", "", "second text")
	region := flag.String("region", "eu-north-1", "AWS region")
	model := flag.String("model", embedding.DefaultModelID, "embedding model id")
	flag.Parse()

	if *first == "" || *second == "" {
		return errors.New("both -a and -b are required")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	embedder, err := bedrock.NewEmbedder(ctx, *region, *model)
	if err != nil {
		return err
	}

	firstResult, err := embedder.Embed(ctx, *first)
	if err != nil {
		return fmt.Errorf("embed first text: %w", err)
	}

	secondResult, err := embedder.Embed(ctx, *second)
	if err != nil {
		return fmt.Errorf("embed second text: %w", err)
	}

	similarity, err := embedding.Cosine(firstResult.Vector, secondResult.Vector)
	if err != nil {
		return err
	}

	fmt.Printf("vector length: %d\n", len(firstResult.Vector))
	fmt.Printf("tokens:        %d + %d\n", firstResult.InputTokens, secondResult.InputTokens)
	fmt.Printf("similarity:    %.3f\n", similarity)
	return nil
}
