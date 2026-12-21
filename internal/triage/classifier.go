package triage

import (
	"context"
	"fmt"

	"github.com/shihab-github/issue-triage/internal/bedrock"
)

// Asker is anything that can answer a prompt with text and token counts.
// The Bedrock client satisfies it, and later a self-hosted model client will too.
type Asker interface {
	Ask(ctx context.Context, systemPrompt string, userText string) (bedrock.Response, error)
}

// This line makes the compiler check that *bedrock.Client satisfies Asker.
var _ Asker = (*bedrock.Client)(nil)

// Classifier turns an issue into a validated classification.
type Classifier struct {
	asker Asker
}

// NewClassifier creates a Classifier that uses the given Asker.
func NewClassifier(asker Asker) *Classifier {
	classifier := &Classifier{
		asker: asker,
	}
	return classifier
}

// Result is a classification together with what the call cost in tokens.
type Result struct {
	Classification Classification
	InputTokens    int
	OutputTokens   int
}

// Classify asks the model about one issue and validates the answer.
func (c *Classifier) Classify(ctx context.Context, issue Issue) (Result, error) {
	response, err := c.asker.Ask(ctx, SystemPrompt, BuildUserMessage(issue))
	if err != nil {
		return Result{}, fmt.Errorf("ask model: %w", err)
	}

	classification, err := ParseClassification(response.Text)
	if err != nil {
		return Result{}, fmt.Errorf("parse model output %q: %w", response.Text, err)
	}

	result := Result{
		Classification: classification,
		InputTokens:    response.InputTokens,
		OutputTokens:   response.OutputTokens,
	}
	return result, nil
}
