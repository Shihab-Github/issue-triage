package webhook

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
)

const (
	headerSignature = "X-Hub-Signature-256"
	headerEvent     = "X-GitHub-Event"
	headerDelivery  = "X-GitHub-Delivery"

	// maxBodyBytes limits how much we read from one request, so that a huge
	// request cannot use up the memory of the server.
	maxBodyBytes = 2 << 20
)

// IssueReceiver is what the handler hands a verified issue to.
// Later phases will store the issue and queue it for classification.
type IssueReceiver interface {
	ReceiveIssue(ctx context.Context, deliveryID string, event IssueEvent) error
}

// Handler is an http.Handler for GitHub webhook deliveries.
type Handler struct {
	secret   []byte
	receiver IssueReceiver
	logger   *slog.Logger
}

// NewHandler creates a Handler. The secret must not be empty, because an empty
// secret would make forged requests easy to produce.
func NewHandler(secret string, receiver IssueReceiver, logger *slog.Logger) (*Handler, error) {
	if secret == "" {
		return nil, errors.New("webhook secret is empty")
	}
	if receiver == nil {
		return nil, errors.New("receiver is nil")
	}
	if logger == nil {
		logger = slog.Default()
	}

	handler := &Handler{
		secret:   []byte(secret),
		receiver: receiver,
		logger:   logger,
	}
	return handler, nil
}

// ServeHTTP checks the request, then passes a verified issue event on.
//
// The order of the checks matters. Cheap checks come first, and nothing in the
// body is parsed or trusted until the signature has been verified.
func (h *Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", http.MethodPost)
		writeText(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	// Read the raw bytes. The signature is computed over exactly these bytes,
	// so we must verify them before decoding them into a struct.
	r.Body = http.MaxBytesReader(w, r.Body, maxBodyBytes)
	body, err := io.ReadAll(r.Body)
	if err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			writeText(w, http.StatusRequestEntityTooLarge, "payload too large")
			return
		}
		writeText(w, http.StatusBadRequest, "could not read body")
		return
	}

	deliveryID := r.Header.Get(headerDelivery)

	err = VerifySignature(h.secret, body, r.Header.Get(headerSignature))
	if err != nil {
		// The answer is always the same short text, so a caller learns nothing
		// about why the check failed. The reason goes to our log only.
		h.logger.Warn("rejected webhook", "reason", err.Error(), "delivery", deliveryID)
		writeText(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	if deliveryID == "" {
		writeText(w, http.StatusBadRequest, "missing delivery id")
		return
	}

	eventName := r.Header.Get(headerEvent)

	switch eventName {
	case "ping":
		// GitHub sends a ping when a webhook is created. It only checks that we answer.
		writeText(w, http.StatusOK, "pong")
	case "issues":
		h.handleIssues(w, r, deliveryID, body)
	default:
		h.logger.Debug("ignored event", "event", eventName, "delivery", deliveryID)
		writeText(w, http.StatusAccepted, "ignored")
	}
}

func (h *Handler) handleIssues(w http.ResponseWriter, r *http.Request, deliveryID string, body []byte) {
	var event IssueEvent

	err := json.Unmarshal(body, &event)
	if err != nil {
		writeText(w, http.StatusBadRequest, "invalid json")
		return
	}

	if event.Issue.Number <= 0 {
		writeText(w, http.StatusBadRequest, "missing issue number")
		return
	}

	// For now only newly opened issues are triaged.
	if event.Action != "opened" {
		h.logger.Debug("ignored issue action", "action", event.Action, "delivery", deliveryID)
		writeText(w, http.StatusAccepted, "ignored")
		return
	}

	err = h.receiver.ReceiveIssue(r.Context(), deliveryID, event)
	if err != nil {
		// A 5xx answer shows the delivery as failed on GitHub, where it can be redelivered.
		h.logger.Error("receive issue failed", "error", err.Error(), "delivery", deliveryID)
		writeText(w, http.StatusInternalServerError, "internal error")
		return
	}

	writeText(w, http.StatusAccepted, fmt.Sprintf("accepted issue %d", event.Issue.Number))
}

// writeText sends a short plain text answer with the given status code.
func writeText(w http.ResponseWriter, status int, message string) {
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.WriteHeader(status)
	_, _ = fmt.Fprintln(w, message)
}
