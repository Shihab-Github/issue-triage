package textutil

import (
	"strings"
	"unicode"
)

// Sanitize removes control characters, so text written by a stranger cannot
// send escape sequences to your terminal. New lines and tabs are kept.
func Sanitize(text string) string {
	clean := func(character rune) rune {
		if character == '\n' || character == '\t' {
			return character
		}
		if unicode.IsControl(character) {
			return -1
		}
		return character
	}

	return strings.Map(clean, text)
}

// Shorten squeezes all white space into single spaces and cuts the text to
// at most limit characters, adding "..." when something was cut off.
func Shorten(text string, limit int) string {
	oneLine := strings.Join(strings.Fields(text), " ")

	runes := []rune(oneLine)
	if len(runes) <= limit {
		return oneLine
	}

	return string(runes[:limit]) + "..."
}
