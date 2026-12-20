package main

import (
	"context"
	"flag"
	"fmt"
	"os"
	"time"

	"github.com/shihab-github/issue-triage/internal/bedrock"
	"github.com/shihab-github/issue-triage/internal/triage"
)

func main() {
	err := run()
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
}

func run() error {
	region := flag.String("region", "eu-north-1", "AWS region")
	modelID := flag.String("model", "eu.anthropic.claude-haiku-4-5-20251001-v1:0", "Bedrock model ID")
	title := flag.String("title", "", "issue title")
	body := flag.String("body", "", "issue body")
	flag.Parse()

	if *title == "" {
		return fmt.Errorf("the -title flag is required")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	client, err := bedrock.NewClient(ctx, *region, *modelID)
	if err != nil {
		return err
	}

	issue := triage.Issue{
		Title: *title,
		Body:  *body,
	}

	response, err := client.Ask(ctx, triage.SystemPrompt, triage.BuildUserMessage(issue))
	if err != nil {
		return err
	}

	classification, err := triage.ParseClassification(response.Text)
	if err != nil {
		fmt.Println("raw model output:", response.Text)
		return err
	}

	fmt.Printf("label:      %s\n", classification.Label)
	fmt.Printf("confidence: %.2f\n", classification.Confidence)
	fmt.Printf("reason:     %s\n", classification.Reason)
	fmt.Printf("tokens:     %d in, %d out\n", response.InputTokens, response.OutputTokens)
	return nil
}
