package bedrock

import (
	"context"
	"fmt"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/bedrockruntime"
	"github.com/aws/aws-sdk-go-v2/service/bedrockruntime/types"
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

func (c *Client) Ask(ctx context.Context, systemPrompt string, userText string) (Response, error) {
	input := &bedrockruntime.ConverseInput{
		ModelId: aws.String(c.modelID),
		System: []types.SystemContentBlock{
			&types.SystemContentBlockMemberText{Value: systemPrompt},
		},
		Messages: []types.Message{
			{
				Role: types.ConversationRoleUser,
				Content: []types.ContentBlock{
					&types.ContentBlockMemberText{Value: userText},
				},
			},
		},
		InferenceConfig: &types.InferenceConfiguration{
			MaxTokens:   aws.Int32(300),
			Temperature: aws.Float32(0),
		},
	}

	output, err := c.runtime.Converse(ctx, input)

	if err != nil {
		return Response{}, fmt.Errorf("call Bedrock Converse: %w", err)
	}

	message, ok := output.Output.(*types.ConverseOutputMemberMessage)

	if !ok {
		return Response{}, fmt.Errorf("unexpected output type %T", output.Output)
	}

	text := ""

	for _, block := range message.Value.Content {
		textBlock, isText := block.(*types.ContentBlockMemberText)
		if isText {
			text = text + textBlock.Value
		}
	}

	response := Response{Text: text}
	if output.Usage != nil {
		response.InputTokens = int(aws.ToInt32(output.Usage.InputTokens))
		response.OutputTokens = int(*aws.Int32(*output.Usage.OutputTokens))
	}

	return response, nil
}
