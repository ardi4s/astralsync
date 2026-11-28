package model

import (
	"net"
	"net/url"
	"strings"
	"unicode"
	"unicode/utf8"

	"golang.org/x/net/publicsuffix"
)

// SiteName is the short name of a site, for the cover placeholder of a bookmark
// without an image: "my.exness.com" gives "Exness", "translate.google.co.id"
// gives "Google". The registrable domain comes from the public suffix list, so
// "ubuntu.example.co.uk" gives "Example" and not "Co". An IP address is
// returned as it is ("10.27.3.228"), and a single-label host ("nas") is only
// capitalised. It returns "" when the URL has no host.
func SiteName(raw string) string {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil {
		return ""
	}
	host := strings.ToLower(strings.TrimSuffix(u.Hostname(), "."))
	if host == "" {
		return ""
	}
	if net.ParseIP(host) != nil {
		return host
	}
	label := host
	if domain, err := publicsuffix.EffectiveTLDPlusOne(host); err == nil {
		label = domain
	} else if parts := strings.Split(host, "."); len(parts) >= 2 {
		// The host is a public suffix itself, or has an unlisted one: use the
		// label next to the last dot.
		label = strings.Join(parts[len(parts)-2:], ".")
	}
	if i := strings.Index(label, "."); i > 0 {
		label = label[:i]
	}
	return capitalize(label)
}

func capitalize(s string) string {
	first, size := utf8.DecodeRuneInString(s)
	if first == utf8.RuneError {
		return s
	}
	return string(unicode.ToUpper(first)) + s[size:]
}
