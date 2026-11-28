package model

import "testing"

func TestSiteName(t *testing.T) {
	cases := map[string]string{
		"https://my.exness.com/webterminal":           "Exness",
		"https://www.exness.com/":                     "Exness",
		"https://translate.google.co.id/":             "Google",
		"https://vhptrws3wd01.sap.adhi.co.id:44380/x": "Adhi",
		"https://ubuntu.example.co.uk/":               "Example",
		"https://github.com/astralsync":               "Github",
		"https://adhikaryainfra1-my.sharepoint.com/p": "Sharepoint",
		"https://ardi4s.github.io/":                   "Ardi4s",
		"https://EXAMPLE.org":                         "Example",
		"http://localhost:5000/":                      "Localhost",
		"https://nas/":                                "Nas",
		"http://127.0.0.1:5000/":                      "127.0.0.1",
		"https://10.27.3.228:44380/sap?x=1":           "10.27.3.228",
		"http://[::1]:8080/":                          "::1",
		"https://example.com.":                        "Example",
		"":                                            "",
		"not a url":                                   "",
		"mailto:someone@example.com":                  "",
	}
	for raw, want := range cases {
		if got := SiteName(raw); got != want {
			t.Errorf("SiteName(%q) = %q, want %q", raw, got, want)
		}
	}
}

func TestSiteNameSubdomainOfPrivateSuffix(t *testing.T) {
	// github.io is on the public suffix list: the user's own name is the site.
	if got := SiteName("https://someone.github.io/blog"); got != "Someone" {
		t.Errorf("got %q", got)
	}
}
