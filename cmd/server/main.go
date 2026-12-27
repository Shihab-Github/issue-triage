// Command server receives GitHub webhooks for the issue triage service.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/shihab-github/issue-triage/internal/webhook"
)

func main() {
	err := run()
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
}

// logReceiver is a temporary receiver that only writes a log line.
// The next step replaces it with one that stores the issue in Postgres.
type logReceiver struct {
	logger *slog.Logger
}

func (l logReceiver) ReceiveIssue(ctx context.Context, deliveryID string, event webhook.IssueEvent) error {
	// Only identifiers and sizes are logged. Issue text is written by strangers,
	// so it stays out of the logs.
	l.logger.Info("issue received",
		"delivery", deliveryID,
		"repository", event.Repository.FullName,
		"number", event.Issue.Number,
		"title_length", len(event.Issue.Title),
		"body_length", len(event.Issue.Body),
	)
	return nil
}

func run() error {
	address := flag.String("addr", ":8080", "address to listen on")
	flag.Parse()

	// The secret comes from the environment, never from a file in the repository.
	secret := os.Getenv("GITHUB_WEBHOOK_SECRET")
	if secret == "" {
		return errors.New("GITHUB_WEBHOOK_SECRET is not set")
	}

	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))

	handler, err := webhook.NewHandler(secret, logReceiver{logger: logger}, logger)
	if err != nil {
		return fmt.Errorf("create webhook handler: %w", err)
	}

	mux := http.NewServeMux()
	mux.Handle("POST /webhook/github", handler)
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		_, _ = fmt.Fprintln(w, "ok")
	})

	// Timeouts protect the server from clients that connect and then send
	// data very slowly, or never finish.
	server := &http.Server{
		Addr:              *address,
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      10 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	// This context is cancelled when the process receives Ctrl+C or a stop signal.
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	serverErrors := make(chan error, 1)
	go func() {
		logger.Info("listening", "addr", *address)
		serverErrors <- server.ListenAndServe()
	}()

	select {
	case err = <-serverErrors:
		if !errors.Is(err, http.ErrServerClosed) {
			return fmt.Errorf("server: %w", err)
		}
		return nil
	case <-ctx.Done():
		logger.Info("shutting down")
	}

	// Give requests that are already in progress a few seconds to finish.
	shutdownContext, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	err = server.Shutdown(shutdownContext)
	if err != nil {
		return fmt.Errorf("shutdown: %w", err)
	}
	return nil
}
