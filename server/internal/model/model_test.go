package model

import "testing"

func TestNormalizeURL(t *testing.T) {
	same := [][2]string{
		{"https://example.com", "https://example.com/"},
		{"HTTPS://Example.COM/", "https://example.com/"},
		{"https://example.com/a/", "https://example.com/a"},
		{"https://example.com/a#section", "https://example.com/a"},
		{"https://example.com:443/a", "https://example.com/a"},
		{"http://example.com:80", "http://example.com/"},
		{"https://example.com?x=1", "https://example.com/?x=1"},
	}
	for _, pair := range same {
		if a, b := NormalizeURL(pair[0]), NormalizeURL(pair[1]); a != b {
			t.Errorf("%q and %q normalize differently: %q vs %q", pair[0], pair[1], a, b)
		}
	}

	different := [][2]string{
		{"https://example.com/a", "https://example.com/b"},
		{"https://example.com/?x=1", "https://example.com/?x=2"},
		{"http://example.com/", "https://example.com/"},
	}
	for _, pair := range different {
		if NormalizeURL(pair[0]) == NormalizeURL(pair[1]) {
			t.Errorf("%q and %q should stay distinct", pair[0], pair[1])
		}
	}
}
