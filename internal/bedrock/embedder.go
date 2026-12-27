package bedrock

import (
	"context"
	"fmt"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/bedrockruntime"

	"github.com/shihab-github/issue-triage/internal/embedding"
)

// Embedder turns text into embedding vectors with a model on Amazon Bedrock.
type Embedder struct {
	runtime *bedrockruntime.Client
	modelID string
}

// NewEmbedder creates an Embedder. It uses the same credentials as Client,
// which means the Bedrock API key in AWS_BEARER_TOKEN_BEDROCK.
func NewEmbedder(ctx context.Context, region string, modelID string) (*Embedder, error) {
	cfg, err := config.LoadDefaultConfig(ctx, config.WithRegion(region))
	if err != nil {
		return nil, fmt.Errorf("load aws config: %w", err)
	}

	embedder := &Embedder{
		runtime: bedrockruntime.NewFromConfig(cfg),
		modelID: modelID,
	}
	return embedder, nil
}

// Embed sends one text to the model and returns its vector.
//
// Embedding models are called with InvokeModel, not Converse. Each model
// has its own JSON format, and the embedding package knows the one for Titan.
func (e *Embedder) Embed(ctx context.Context, text string) (embedding.Result, error) {
	requestBody, err := embedding.EncodeRequest(text)
	if err != nil {
		return embedding.Result{}, err
	}

	input := &bedrockruntime.InvokeModelInput{
		ModelId:     aws.String(e.modelID),
		ContentType: aws.String("application/json"),
		Accept:      aws.String("application/json"),
		Body:        requestBody,
	}

	output, err := e.runtime.InvokeModel(ctx, input)
	if err != nil {
		return embedding.Result{}, fmt.Errorf("call Bedrock InvokeModel: %w", err)
	}

	result, err := embedding.DecodeResponse(output.Body)
	if err != nil {
		return embedding.Result{}, err
	}
	return result, nil
}
