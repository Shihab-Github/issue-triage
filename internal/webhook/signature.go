// Package webhook receives GitHub webhook deliveries and checks that they are genuine.
package webhook

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
)

// signaturePrefix is how GitHub starts the value of the X-Hub-Signature-256 header.
const signaturePrefix = "sha256="

// ErrMissingSignature means the request had no signature header at all.
var ErrMissingSignature = errors.New("missing signature header")

// ErrInvalidSignature means the signature was malformed or did not match the body.
var ErrInvalidSignature = errors.New("invalid signature")

// VerifySignature checks that header is the HMAC-SHA256 of body, computed with secret.
//
// GitHub computes that value from the raw bytes of the request body and the secret
// that you typed into the webhook settings. Only someone who knows the secret can
// produce a matching value, so a match proves that the request came from GitHub
// and that the body was not changed on the way.
func VerifySignature(secret []byte, body []byte, header string) error {
	if header == "" {
		return ErrMissingSignature
	}

	hasPrefix := strings.HasPrefix(header, signaturePrefix)
	if !hasPrefix {
		return ErrInvalidSignature
	}

	hexPart := strings.TrimPrefix(header, signaturePrefix)

	received, err := hex.DecodeString(hexPart)
	if err != nil {
		return ErrInvalidSignature
	}

	mac := hmac.New(sha256.New, secret)

	_, err = mac.Write(body)
	if err != nil {
		return fmt.Errorf("compute signature: %w", err)
	}

	expected := mac.Sum(nil)

	// hmac.Equal compares in constant time. A normal == comparison stops at the
	// first different byte, and the time it takes can leak how much of a guess
	// was correct.
	matches := hmac.Equal(received, expected)
	if !matches {
		return ErrInvalidSignature
	}

	return nil
}
