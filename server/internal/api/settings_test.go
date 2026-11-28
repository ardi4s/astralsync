package api_test

import (
	"context"
	"net/http"
	"strings"
	"testing"
	"time"
)

type settingsJSON struct {
	HistoryRetentionDays int `json:"historyRetentionDays"`
	Deleted              int `json:"deleted"`
}

func TestHistoryRetentionSetting(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)
	env.seedHistory(t, key, 3) // visited within the last hour

	got := decode[settingsJSON](t, env.request(t, http.MethodGet, "/api/settings", nil, false))
	if got.HistoryRetentionDays != 30 {
		t.Fatalf("default = %d, want the server's 30", got.HistoryRetentionDays)
	}

	// The demo vault holds visits from a day or more ago. One day would delete some: ask first.
	response := env.request(t, http.MethodPatch, "/api/settings", map[string]any{"historyRetentionDays": 1}, true)
	body := decode[struct {
		Error struct {
			Code    string `json:"code"`
			Message string `json:"message"`
		} `json:"error"`
	}](t, response)
	if response.StatusCode != http.StatusConflict || body.Error.Code != "confirm_required" || !strings.Contains(body.Error.Message, "older than 1 day will be deleted") {
		t.Fatalf("asking: %d %+v", response.StatusCode, body.Error)
	}
	if env.historyList(t, "").Total == 0 {
		t.Fatal("asking deleted history")
	}
	if now := decode[settingsJSON](t, env.request(t, http.MethodGet, "/api/settings", nil, false)); now.HistoryRetentionDays != 30 {
		t.Fatalf("asking changed the setting to %d", now.HistoryRetentionDays)
	}

	// Confirmed.
	applied := decode[settingsJSON](t, env.request(t, http.MethodPatch, "/api/settings", map[string]any{"historyRetentionDays": 1, "confirm": true}, true))
	if applied.HistoryRetentionDays != 1 || applied.Deleted == 0 {
		t.Fatalf("applied = %+v, want 1 day and some visits deleted", applied)
	}
	list := env.historyList(t, "")
	if list.Total == 0 {
		t.Fatal("the visits of the last hour were deleted too")
	}

	// A visit older than the choice is refused on its way in.
	old := time.Now().UTC().Add(-48 * time.Hour).Format(time.RFC3339)
	response = env.asDevice(t, key, http.MethodPost, "/api/sync/history", map[string]any{
		"events": []map[string]string{{"url": "https://old.example/", "title": "Old", "visitedAt": old}},
	})
	if response.StatusCode != http.StatusBadRequest {
		t.Fatalf("a 48-hour-old visit under a 1-day retention: status %d, want 400", response.StatusCode)
	}

	// The maintenance run deletes what has since aged out.
	env.seedHistory(t, key, 1)
	if _, err := env.api.PurgeExpired(context.Background(), time.Now().Add(3*24*time.Hour)); err != nil {
		t.Fatal(err)
	}
	if env.historyList(t, "").Total != 0 {
		t.Fatalf("after the maintenance run three days on, %d visits are left", env.historyList(t, "").Total)
	}
}

func TestSettingsAreCheckedAndProtected(t *testing.T) {
	env := newEnv(t)
	for _, days := range []int{0, -3, 366} {
		if r := env.request(t, http.MethodPatch, "/api/settings", map[string]any{"historyRetentionDays": days, "confirm": true}, true); r.StatusCode != http.StatusBadRequest {
			t.Errorf("%d days: status %d, want 400", days, r.StatusCode)
		}
	}
	if r := env.request(t, http.MethodPatch, "/api/settings", map[string]any{}, true); r.StatusCode != http.StatusBadRequest {
		t.Errorf("an empty change: status %d, want 400", r.StatusCode)
	}
	if r := env.request(t, http.MethodPatch, "/api/settings", map[string]any{"historyRetentionDays": 7, "confirm": true}, false); r.StatusCode != http.StatusForbidden {
		t.Errorf("without CSRF: status %d, want 403", r.StatusCode)
	}
	// A paired browser may read the setting but not change it.
	key := env.deviceKey(t)
	if r := env.asDevice(t, key, http.MethodGet, "/api/settings", nil); r.StatusCode != http.StatusOK {
		t.Errorf("device read: status %d, want 200", r.StatusCode)
	}
	if r := env.asDevice(t, key, http.MethodPatch, "/api/settings", map[string]any{"historyRetentionDays": 7, "confirm": true}); r.StatusCode != http.StatusForbidden {
		t.Errorf("device change: status %d, want 403", r.StatusCode)
	}
	if got := decode[settingsJSON](t, env.request(t, http.MethodGet, "/api/settings", nil, false)); got.HistoryRetentionDays != 30 {
		t.Errorf("a refused change left %d", got.HistoryRetentionDays)
	}
}
