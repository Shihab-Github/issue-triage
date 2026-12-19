package bedrock

import (
	"context"
	"fmt"

	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/bedrockruntime"
)

type Client struct {
	runtime *bedrockruntime.Client
	modelID string
}

type Response struct {
	Text         string
	InputTokens  int
	OutputTokens int
}

func NewClient(ctx context.Context, region string, modelID string) (*Client, error) {
	cfg, err := config.LoadDefaultConfig(ctx, config.WithRegion(region))

	if err != nil {
		return nil, fmt.Errorf("load aws config: %w", err)
	}

	runtime := bedrockruntime.NewFromConfig(cfg)

	client := &Client{
		runtime: runtime,
		modelID: modelID,
	}

	return client, nil
}
