package webhook

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

const testSecret = "test-secret"

// fakeReceiver records what the handler hands over.
type fakeReceiver struct {
	calls       int
	lastID      string
	lastEvent   IssueEvent
	errorToGive error
}

func (f *fakeReceiver) ReceiveIssue(ctx context.Context, deliveryID string, event IssueEvent) error {
	f.calls = f.calls + 1
	f.lastID = deliveryID
	f.lastEvent = event
	return f.errorToGive
}

func newTestHandler(t *testing.T, receiver IssueReceiver) *Handler {
	t.Helper()

	logger := slog.New(slog.NewTextHandler(io.Discard, nil))

	handler, err := NewHandler(testSecret, receiver, logger)
	if err != nil {
		t.Fatalf("create handler: %v", err)
	}
	return handler
}

const openedIssueBody = `{
  "action": "opened",
  "issue": {"number": 42, "title": "App crashes", "body": "It closes on save.", "html_url": "https://example.test/issues/42"},
  "repository": {"full_name": "someone/project"}
}`

// send builds a request, signs the body with the test secret unless told otherwise,
// and returns the recorded response.
func send(handler *Handler, method string, eventName string, deliveryID string, body string, signature string) *httptest.ResponseRecorder {
	request := httptest.NewRequest(method, "/webhook/github", strings.NewReader(body))
	if eventName != "" {
		request.Header.Set(headerEvent, eventName)
	}
	if deliveryID != "" {
		request.Header.Set(headerDelivery, deliveryID)
	}
	if signature != "" {
		request.Header.Set(headerSignature, signature)
	}

	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)
	return recorder
}

func TestHandlerAcceptsOpenedIssue(t *testing.T) {
	receiver := &fakeReceiver{}
	handler := newTestHandler(t, receiver)

	signature := signBody(testSecret, []byte(openedIssueBody))
	response := send(handler, http.MethodPost, "issues", "delivery-1", openedIssueBody, signature)

	if response.Code != http.StatusAccepted {
		t.Fatalf("expected 202, got %d", response.Code)
	}
	if receiver.calls != 1 {
		t.Fatalf("expected one call to the receiver, got %d", receiver.calls)
	}
	if receiver.lastID != "delivery-1" {
		t.Errorf("expected delivery id delivery-1, got %q", receiver.lastID)
	}
	if receiver.lastEvent.Issue.Number != 42 {
		t.Errorf("expected issue number 42, got %d", receiver.lastEvent.Issue.Number)
	}
	if receiver.lastEvent.Issue.Title != "App crashes" {
		t.Errorf("unexpected title %q", receiver.lastEvent.Issue.Title)
	}
	if receiver.lastEvent.Repository.FullName != "someone/project" {
		t.Errorf("unexpected repository %q", receiver.lastEvent.Repository.FullName)
	}
}

func TestHandlerRejectsWrongSignature(t *testing.T) {
	receiver := &fakeReceiver{}
	handler := newTestHandler(t, receiver)

	signature := signBody("not-the-secret", []byte(openedIssueBody))
	response := send(handler, http.MethodPost, "issues", "delivery-1", openedIssueBody, signature)

	if response.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", response.Code)
	}
	if receiver.calls != 0 {
		t.Fatalf("the receiver must not be called, got %d calls", receiver.calls)
	}
}

func TestHandlerRejectsMissingSignature(t *testing.T) {
	receiver := &fakeReceiver{}
	handler := newTestHandler(t, receiver)

	response := send(handler, http.MethodPost, "issues", "delivery-1", openedIssueBody, "")

	if response.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", response.Code)
	}
	if receiver.calls != 0 {
		t.Fatalf("the receiver must not be called, got %d calls", receiver.calls)
	}
}

func TestHandlerRejectsBodyChangedAfterSigning(t *testing.T) {
	receiver := &fakeReceiver{}
	handler := newTestHandler(t, receiver)

	signature := signBody(testSecret, []byte(openedIssueBody))
	changedBody := strings.Replace(openedIssueBody, "App crashes", "Something else", 1)

	response := send(handler, http.MethodPost, "issues", "delivery-1", changedBody, signature)

	if response.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", response.Code)
	}
	if receiver.calls != 0 {
		t.Fatalf("the receiver must not be called, got %d calls", receiver.calls)
	}
}

func TestHandlerAnswersPing(t *testing.T) {
	receiver := &fakeReceiver{}
	handler := newTestHandler(t, receiver)

	body := `{"zen":"Keep it logically awesome."}`
	signature := signBody(testSecret, []byte(body))
	response := send(handler, http.MethodPost, "ping", "delivery-2", body, signature)

	if response.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", response.Code)
	}
	if receiver.calls != 0 {
		t.Fatalf("a ping must not reach the receiver, got %d calls", receiver.calls)
	}
}

func TestHandlerIgnoresOtherIssueActions(t *testing.T) {
	receiver := &fakeReceiver{}
	handler := newTestHandler(t, receiver)

	body := strings.Replace(openedIssueBody, `"opened"`, `"closed"`, 1)
	signature := signBody(testSecret, []byte(body))
	response := send(handler, http.MethodPost, "issues", "delivery-3", body, signature)

	if response.Code != http.StatusAccepted {
		t.Fatalf("expected 202, got %d", response.Code)
	}
	if receiver.calls != 0 {
		t.Fatalf("a closed issue must not reach the receiver, got %d calls", receiver.calls)
	}
}

func TestHandlerIgnoresOtherEvents(t *testing.T) {
	receiver := &fakeReceiver{}
	handler := newTestHandler(t, receiver)

	body := `{"action":"created"}`
	signature := signBody(testSecret, []byte(body))
	response := send(handler, http.MethodPost, "star", "delivery-4", body, signature)

	if response.Code != http.StatusAccepted {
		t.Fatalf("expected 202, got %d", response.Code)
	}
	if receiver.calls != 0 {
		t.Fatalf("an unrelated event must not reach the receiver, got %d calls", receiver.calls)
	}
}

func TestHandlerRejectsOtherMethods(t *testing.T) {
	receiver := &fakeReceiver{}
	handler := newTestHandler(t, receiver)

	response := send(handler, http.MethodGet, "", "", "", "")

	if response.Code != http.StatusMethodNotAllowed {
		t.Fatalf("expected 405, got %d", response.Code)
	}
	if response.Header().Get("Allow") != http.MethodPost {
		t.Errorf("expected an Allow header with POST, got %q", response.Header().Get("Allow"))
	}
}

func TestHandlerRejectsMalformedJSONAfterVerifying(t *testing.T) {
	receiver := &fakeReceiver{}
	handler := newTestHandler(t, receiver)

	body := `{not json`
	signature := signBody(testSecret, []byte(body))
	response := send(handler, http.MethodPost, "issues", "delivery-5", body, signature)

	if response.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", response.Code)
	}
	if receiver.calls != 0 {
		t.Fatalf("the receiver must not be called, got %d calls", receiver.calls)
	}
}

func TestHandlerRejectsIssueWithoutNumber(t *testing.T) {
	receiver := &fakeReceiver{}
	handler := newTestHandler(t, receiver)

	body := `{"action":"opened","issue":{"title":"no number"},"repository":{"full_name":"a/b"}}`
	signature := signBody(testSecret, []byte(body))
	response := send(handler, http.MethodPost, "issues", "delivery-6", body, signature)

	if response.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", response.Code)
	}
	if receiver.calls != 0 {
		t.Fatalf("the receiver must not be called, got %d calls", receiver.calls)
	}
}

func TestHandlerRejectsMissingDeliveryID(t *testing.T) {
	receiver := &fakeReceiver{}
	handler := newTestHandler(t, receiver)

	signature := signBody(testSecret, []byte(openedIssueBody))
	response := send(handler, http.MethodPost, "issues", "", openedIssueBody, signature)

	if response.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", response.Code)
	}
	if receiver.calls != 0 {
		t.Fatalf("the receiver must not be called, got %d calls", receiver.calls)
	}
}

func TestHandlerRejectsOversizedBody(t *testing.T) {
	receiver := &fakeReceiver{}
	handler := newTestHandler(t, receiver)

	hugeBody := strings.Repeat("a", maxBodyBytes+1)
	response := send(handler, http.MethodPost, "issues", "delivery-7", hugeBody, "sha256=00")

	if response.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("expected 413, got %d", response.Code)
	}
	if receiver.calls != 0 {
		t.Fatalf("the receiver must not be called, got %d calls", receiver.calls)
	}
}

func TestHandlerReturnsErrorWhenReceiverFails(t *testing.T) {
	receiver := &fakeReceiver{errorToGive: errors.New("database is down")}
	handler := newTestHandler(t, receiver)

	signature := signBody(testSecret, []byte(openedIssueBody))
	response := send(handler, http.MethodPost, "issues", "delivery-8", openedIssueBody, signature)

	if response.Code != http.StatusInternalServerError {
		t.Fatalf("expected 500, got %d", response.Code)
	}
	if strings.Contains(response.Body.String(), "database") {
		t.Errorf("the response must not leak internal error details: %q", response.Body.String())
	}
}

func TestNewHandlerRejectsEmptySecret(t *testing.T) {
	_, err := NewHandler("", &fakeReceiver{}, nil)
	if err == nil {
		t.Fatal("expected an error for an empty secret")
	}
}

func TestNewHandlerRejectsNilReceiver(t *testing.T) {
	_, err := NewHandler(testSecret, nil, nil)
	if err == nil {
		t.Fatal("expected an error for a nil receiver")
	}
}
