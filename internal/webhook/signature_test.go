package webhook

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"testing"
)

// signBody computes a valid signature header value the way GitHub does.
func signBody(secret string, body []byte) string {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write(body)
	return "sha256=" + hex.EncodeToString(mac.Sum(nil))
}

// TestVerifySignatureKnownAnswer uses the example from GitHub's documentation
// for validating webhook deliveries, so the code is checked against a value
// that this project did not compute itself.
func TestVerifySignatureKnownAnswer(t *testing.T) {
	secret := []byte("It's a Secret to Everybody")
	body := []byte("Hello, World!")
	header := "sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17"

	err := VerifySignature(secret, body, header)
	if err != nil {
		t.Fatalf("expected the documented example to verify, got %v", err)
	}
}

func TestVerifySignatureAcceptsValidSignature(t *testing.T) {
	body := []byte(`{"action":"opened"}`)
	header := signBody("my-secret", body)

	err := VerifySignature([]byte("my-secret"), body, header)
	if err != nil {
		t.Fatalf("expected a valid signature to pass, got %v", err)
	}
}

func TestVerifySignatureRejectsWrongSecret(t *testing.T) {
	body := []byte(`{"action":"opened"}`)
	header := signBody("another-secret", body)

	err := VerifySignature([]byte("my-secret"), body, header)
	if !errors.Is(err, ErrInvalidSignature) {
		t.Fatalf("expected ErrInvalidSignature, got %v", err)
	}
}

func TestVerifySignatureRejectsChangedBody(t *testing.T) {
	signedBody := []byte(`{"action":"opened"}`)
	header := signBody("my-secret", signedBody)

	changedBody := []byte(`{"action":"closed"}`)

	err := VerifySignature([]byte("my-secret"), changedBody, header)
	if !errors.Is(err, ErrInvalidSignature) {
		t.Fatalf("expected ErrInvalidSignature, got %v", err)
	}
}

func TestVerifySignatureRejectsMissingHeader(t *testing.T) {
	err := VerifySignature([]byte("my-secret"), []byte("body"), "")
	if !errors.Is(err, ErrMissingSignature) {
		t.Fatalf("expected ErrMissingSignature, got %v", err)
	}
}

func TestVerifySignatureRejectsMalformedHeaders(t *testing.T) {
	body := []byte("body")
	validHex := signBody("my-secret", body)[len("sha256="):]

	malformed := []string{
		validHex,                    // no "sha256=" prefix
		"sha1=" + validHex,          // the older algorithm name
		"sha256=",                   // prefix only
		"sha256=not-hex-at-all",     // not hexadecimal
		"sha256=" + validHex[:20],   // too short
		"sha256=" + validHex + "00", // too long
	}

	for _, header := range malformed {
		err := VerifySignature([]byte("my-secret"), body, header)
		if !errors.Is(err, ErrInvalidSignature) {
			t.Errorf("header %q: expected ErrInvalidSignature, got %v", header, err)
		}
	}
}
