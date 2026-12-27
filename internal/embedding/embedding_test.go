package embedding

import (
	"encoding/json"
	"strings"
	"testing"
	"unicode/utf8"
)

func TestEncodeRequestHasTheFieldsTitanExpects(t *testing.T) {
	body, err := EncodeRequest("hello")
	if err != nil {
		t.Fatalf("encode: %v", err)
	}

	var decoded map[string]any
	err = json.Unmarshal(body, &decoded)
	if err != nil {
		t.Fatalf("the request is not valid JSON: %v", err)
	}

	if decoded["inputText"] != "hello" {
		t.Errorf("inputText: got %v", decoded["inputText"])
	}
	if decoded["dimensions"] != float64(Dimensions) {
		t.Errorf("dimensions: got %v", decoded["dimensions"])
	}
	if decoded["normalize"] != true {
		t.Errorf("normalize: got %v", decoded["normalize"])
	}
}

func TestEncodeRequestRejectsEmptyText(t *testing.T) {
	_, err := EncodeRequest("")
	if err == nil {
		t.Fatal("expected an error for empty text")
	}
}

// makeResponse builds a model answer with the given number of values.
func makeResponse(numbers int, tokens int) []byte {
	values := make([]float32, numbers)
	for position := range values {
		values[position] = 0.5
	}

	body, _ := json.Marshal(map[string]any{
		"embedding":           values,
		"inputTextTokenCount": tokens,
	})
	return body
}

func TestDecodeResponseAcceptsCorrectLength(t *testing.T) {
	result, err := DecodeResponse(makeResponse(Dimensions, 17))
	if err != nil {
		t.Fatalf("decode: %v", err)
	}

	if len(result.Vector) != Dimensions {
		t.Errorf("vector length: got %d", len(result.Vector))
	}
	if result.InputTokens != 17 {
		t.Errorf("tokens: got %d", result.InputTokens)
	}
}

func TestDecodeResponseRejectsWrongLength(t *testing.T) {
	for _, numbers := range []int{0, 256, Dimensions - 1, Dimensions + 1} {
		_, err := DecodeResponse(makeResponse(numbers, 1))
		if err == nil {
			t.Errorf("expected an error for %d numbers", numbers)
		}
	}
}

func TestDecodeResponseRejectsBadJSON(t *testing.T) {
	_, err := DecodeResponse([]byte("not json"))
	if err == nil {
		t.Fatal("expected an error")
	}
}

func TestDecodeResponseRejectsMissingEmbedding(t *testing.T) {
	_, err := DecodeResponse([]byte(`{"inputTextTokenCount": 3}`))
	if err == nil {
		t.Fatal("expected an error when the embedding is missing")
	}
}

func TestIssueTextPutsTitleFirst(t *testing.T) {
	text := IssueText("App crashes", "It closes on save.")

	if text != "App crashes\n\nIt closes on save." {
		t.Errorf("unexpected text %q", text)
	}
}

func TestIssueTextRemovesControlCharacters(t *testing.T) {
	text := IssueText("title\x1b[31m", "body\x00")

	if strings.ContainsAny(text, "\x1b\x00") {
		t.Errorf("control characters are still there: %q", text)
	}
}

func TestIssueTextIsCutToTheLimit(t *testing.T) {
	text := IssueText("t", strings.Repeat("a", MaxTextRunes*2))

	if utf8.RuneCountInString(text) != MaxTextRunes {
		t.Errorf("expected %d characters, got %d", MaxTextRunes, utf8.RuneCountInString(text))
	}
}

func TestIssueTextNeverSplitsAMultiByteCharacter(t *testing.T) {
	text := IssueText("t", strings.Repeat("ü", MaxTextRunes*2))

	if !utf8.ValidString(text) {
		t.Fatal("the text is no longer valid UTF-8")
	}
}

func TestCosineOfIdenticalVectorsIsOne(t *testing.T) {
	vector := []float32{1, 2, 3}

	got, err := Cosine(vector, vector)
	if err != nil {
		t.Fatalf("cosine: %v", err)
	}
	if got < 0.9999 || got > 1.0001 {
		t.Errorf("expected 1, got %v", got)
	}
}

func TestCosineOfPerpendicularVectorsIsZero(t *testing.T) {
	got, err := Cosine([]float32{1, 0}, []float32{0, 1})
	if err != nil {
		t.Fatalf("cosine: %v", err)
	}
	if got < -0.0001 || got > 0.0001 {
		t.Errorf("expected 0, got %v", got)
	}
}

func TestCosineOfOppositeVectorsIsMinusOne(t *testing.T) {
	got, err := Cosine([]float32{1, 2}, []float32{-1, -2})
	if err != nil {
		t.Fatalf("cosine: %v", err)
	}
	if got > -0.9999 {
		t.Errorf("expected -1, got %v", got)
	}
}

func TestCosineIgnoresVectorLength(t *testing.T) {
	short, _ := Cosine([]float32{1, 1}, []float32{1, 0})
	long, _ := Cosine([]float32{100, 100}, []float32{1, 0})

	if short-long > 0.0001 || long-short > 0.0001 {
		t.Errorf("length changed the result: %v and %v", short, long)
	}
}

func TestCosineRejectsBadInput(t *testing.T) {
	_, err := Cosine([]float32{1}, []float32{1, 2})
	if err == nil {
		t.Error("expected an error for different lengths")
	}

	_, err = Cosine(nil, nil)
	if err == nil {
		t.Error("expected an error for empty vectors")
	}

	_, err = Cosine([]float32{0, 0}, []float32{1, 1})
	if err == nil {
		t.Error("expected an error for a zero vector")
	}
}
