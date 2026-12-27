// Package embedding prepares text for an embedding model and reads its answer.
//
// An embedding is a list of numbers that stands for the meaning of a text.
// Two texts about the same thing get lists that point in nearly the same
// direction, which is how duplicate issues are found.
//
// Nothing in this package calls the network, so it can be tested without AWS.
package embedding

import (
	"encoding/json"
	"errors"
	"fmt"
	"math"

	"github.com/shihab-github/issue-triage/internal/textutil"
)

const (
	// DefaultModelID is Amazon Titan Text Embeddings V2.
	DefaultModelID = "amazon.titan-embed-text-v2:0"

	// Dimensions is the length of every vector. Titan V2 can produce 256, 512
	// or 1024 numbers. The database column has to use the same number.
	Dimensions = 1024

	// MaxTextRunes limits how much of an issue is embedded. The model accepts
	// much more, but the start of an issue says what it is about, and a shorter
	// input is cheaper and faster.
	MaxTextRunes = 8000
)

// Result is what one call to the embedding model returns.
type Result struct {
	Vector      []float32
	InputTokens int
}

// titanRequest is the JSON body that Titan Text Embeddings V2 expects.
type titanRequest struct {
	InputText  string `json:"inputText"`
	Dimensions int    `json:"dimensions"`
	Normalize  bool   `json:"normalize"`
}

// titanResponse is the part of the JSON answer that we use.
type titanResponse struct {
	Embedding           []float32 `json:"embedding"`
	InputTextTokenCount int       `json:"inputTextTokenCount"`
}

// EncodeRequest builds the request body for one text.
//
// Normalize asks the model to scale every vector to length 1. Then cosine
// similarity, which is what the database will use, compares only direction.
func EncodeRequest(text string) ([]byte, error) {
	if text == "" {
		return nil, errors.New("text to embed is empty")
	}

	request := titanRequest{
		InputText:  text,
		Dimensions: Dimensions,
		Normalize:  true,
	}

	body, err := json.Marshal(request)
	if err != nil {
		return nil, fmt.Errorf("encode embedding request: %w", err)
	}
	return body, nil
}

// DecodeResponse reads the model's answer and checks that it has the shape
// the rest of the program relies on.
func DecodeResponse(body []byte) (Result, error) {
	var response titanResponse

	err := json.Unmarshal(body, &response)
	if err != nil {
		return Result{}, fmt.Errorf("decode embedding response: %w", err)
	}

	if len(response.Embedding) != Dimensions {
		return Result{}, fmt.Errorf("expected %d numbers in the embedding, got %d", Dimensions, len(response.Embedding))
	}

	result := Result{
		Vector:      response.Embedding,
		InputTokens: response.InputTextTokenCount,
	}
	return result, nil
}

// IssueText turns an issue into the one text that gets embedded.
//
// The title comes first because it is the best short summary. Control
// characters are removed, and the text is cut to MaxTextRunes characters.
func IssueText(title string, body string) string {
	combined := textutil.Sanitize(title) + "\n\n" + textutil.Sanitize(body)

	runes := []rune(combined)
	if len(runes) > MaxTextRunes {
		runes = runes[:MaxTextRunes]
	}

	// Cutting by runes, not bytes, never splits a multi-byte character.
	return string(runes)
}

// Cosine measures how similar two vectors are by the angle between them.
//
// The answer is 1 when they point the same way, 0 when they are unrelated
// and -1 when they point in opposite directions. Texts with the same meaning
// land close to 1. The length of a vector does not matter, only its direction.
func Cosine(first []float32, second []float32) (float64, error) {
	if len(first) != len(second) {
		return 0, fmt.Errorf("vectors have different lengths: %d and %d", len(first), len(second))
	}
	if len(first) == 0 {
		return 0, errors.New("vectors are empty")
	}

	var dotProduct float64
	var firstLengthSquared float64
	var secondLengthSquared float64

	for position := range first {
		a := float64(first[position])
		b := float64(second[position])

		dotProduct = dotProduct + a*b
		firstLengthSquared = firstLengthSquared + a*a
		secondLengthSquared = secondLengthSquared + b*b
	}

	if firstLengthSquared == 0 || secondLengthSquared == 0 {
		return 0, errors.New("a vector has length zero")
	}

	return dotProduct / (math.Sqrt(firstLengthSquared) * math.Sqrt(secondLengthSquared)), nil
}
