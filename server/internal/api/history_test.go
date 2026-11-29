package api_test

import (
	"fmt"
	"net/http"
	"testing"
	"time"

	"github.com/astralsync/astralsync/server/internal/store"
)

type historyListJSON struct {
	Events []struct {
		ID string `json:"id"`
	} `json:"events"`
	Total int `json:"total"`
}

// seedHistory sends n visits from one paired browser, 200 at a time (the batch limit), on top of the
// demo vault's own history.
func (e *testEnv) seedHistory(t *testing.T, key string, n int) {
	t.Helper()
	base := time.Now().UTC().Add(-time.Hour)
	for start := 0; start < n; start += 200 {
		events := []map[string]string{}
		for i := start; i < n && i < start+200; i++ {
			events = append(events, map[string]string{
				"url":       fmt.Sprintf("https://history.example/page-%d", i),
				"title":     fmt.Sprintf("Page %d", i),
				"visitedAt": base.Add(-time.Duration(i) * time.Second).Format(time.RFC3339),
			})
		}
		response := e.asDevice(t, key, http.MethodPost, "/api/sync/history", map[string]any{"events": events})
		if response.StatusCode != http.StatusOK {
			t.Fatalf("seed history status = %d", response.StatusCode)
		}
		response.Body.Close()
	}
}

func (e *testEnv) historyList(t *testing.T, query string) historyListJSON {
	t.Helper()
	response := e.request(t, http.MethodGet, "/api/history"+query, nil, false)
	if response.StatusCode != http.StatusOK {
		t.Fatalf("history %q status = %d", query, response.StatusCode)
	}
	return decode[historyListJSON](t, response)
}

func TestHistoryLimitAndTotal(t *testing.T) {
	env := newEnv(t)
	demo := env.historyList(t, "").Total
	env.seedHistory(t, env.deviceKey(t), 250)
	want := demo + 250

	// No limit: the default of 100, and the list says how many there are.
	first := env.historyList(t, "")
	if len(first.Events) != store.DefaultHistoryLimit || first.Total != want {
		t.Fatalf("default: %d events of %d, want %d of %d", len(first.Events), first.Total, store.DefaultHistoryLimit, want)
	}
	// A limit the owner chose.
	if got := env.historyList(t, "?limit=250"); len(got.Events) != 250 || got.Total != want {
		t.Fatalf("limit=250: %d events of %d", len(got.Events), got.Total)
	}
	// More than there is, and more than the maximum, both give what exists, up to the maximum.
	// (A limit over 500 used to fall back to 100.)
	for _, query := range []string{"?limit=501", "?limit=99999"} {
		if got := env.historyList(t, query); len(got.Events) != want {
			t.Fatalf("%s: %d events, want all %d", query, len(got.Events), want)
		}
	}
	// Nonsense falls back to the default.
	for _, query := range []string{"?limit=0", "?limit=-5", "?limit=abc"} {
		if got := env.historyList(t, query); len(got.Events) != store.DefaultHistoryLimit {
			t.Fatalf("%s: %d events, want the default %d", query, len(got.Events), store.DefaultHistoryLimit)
		}
	}
}

func TestHistoryAndTabsReportWhatIsAlreadyBookmarked(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)
	env.seedHistory(t, key, 2)
	const kept = "https://history.example/page-0"
	env.createBookmark(t, kept, "Kept")

	type row struct {
		URL        string `json:"url"`
		Bookmarked bool   `json:"bookmarked"`
	}
	var history struct {
		Events []row `json:"events"`
	}
	response := env.request(t, http.MethodGet, "/api/history?limit=500", nil, false)
	history = decode[struct {
		Events []row `json:"events"`
	}](t, response)
	seen := 0
	for _, event := range history.Events {
		switch event.URL {
		case kept:
			seen++
			if !event.Bookmarked {
				t.Fatalf("%s should be bookmarked", event.URL)
			}
		case "https://history.example/page-1":
			seen++
			if event.Bookmarked {
				t.Fatalf("%s should not be bookmarked", event.URL)
			}
		}
	}
	if seen != 2 {
		t.Fatalf("saw %d of the 2 seeded rows", seen)
	}
}
