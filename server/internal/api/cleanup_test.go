package api_test

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"testing"
	"time"

	"github.com/astralsync/astralsync/server/internal/api"
	"github.com/astralsync/astralsync/server/internal/auth"
	"github.com/astralsync/astralsync/server/internal/config"
)

// Cached images go with their bookmark on every path that deletes it, not only
// the dashboard's delete buttons.

func TestSyncDeleteRemovesCachedFiles(t *testing.T) {
	env, dir := newMediaEnv(t, api.Options{})
	key := env.deviceKey(t)
	b := env.createCached(t, "https://example.com/sync-media", "Sync media")
	if got := len(mediaFiles(t, dir)); got != 2 {
		t.Fatalf("files before = %d, want 2", got)
	}
	reply := env.mustOps(t, key, op{"clientOpId": "m1", "type": "deleteBookmark", "id": b.ID, "baseVersion": b.Version})
	if reply.Results[0].Status != "applied" {
		t.Fatalf("delete = %+v", reply.Results[0])
	}
	if left := mediaFiles(t, dir); len(left) != 0 {
		t.Fatalf("files after sync delete = %v", left)
	}
}

func TestRefusedSyncDeleteKeepsCachedFiles(t *testing.T) {
	env, dir := newMediaEnv(t, api.Options{})
	key := env.deviceKey(t)
	b := env.createCached(t, "https://example.com/kept-media", "Kept media")
	// Stale base version: the edit wins and nothing is deleted.
	reply := env.mustOps(t, key, op{"clientOpId": "m2", "type": "deleteBookmark", "id": b.ID, "baseVersion": 0})
	if reply.Results[0].Status != "conflict" {
		t.Fatalf("delete = %+v", reply.Results[0])
	}
	if got := len(mediaFiles(t, dir)); got != 2 {
		t.Fatalf("files after refused delete = %d, want 2", got)
	}
}

func TestCascadeFolderDeleteRemovesCachedFiles(t *testing.T) {
	env, dir := newMediaEnv(t, api.Options{})
	folder := env.mustCreateFolder(t, "Doomed", nil)
	b := env.createCached(t, "https://example.com/in-doomed", "In doomed")
	expectStatus(t, env.request(t, http.MethodPatch, "/api/bookmarks/"+b.ID, map[string]any{
		"title": "In doomed", "description": "", "folderId": folder.ID, "tags": []any{},
	}, true), http.StatusOK)

	// Without cascade the bookmark moves to Inbox and keeps its images.
	keep := env.mustCreateFolder(t, "Kept", nil)
	expectStatus(t, env.request(t, http.MethodDelete, "/api/folders/"+keep.ID, nil, true), http.StatusNoContent)
	if got := len(mediaFiles(t, dir)); got != 2 {
		t.Fatalf("files after plain delete = %d, want 2", got)
	}

	expectStatus(t, env.request(t, http.MethodDelete, "/api/folders/"+folder.ID+"?cascade=true", nil, true), http.StatusNoContent)
	if left := mediaFiles(t, dir); len(left) != 0 {
		t.Fatalf("files after cascade delete = %v", left)
	}
}

func TestRetentionPurgeRemovesLeftoverFiles(t *testing.T) {
	env, dir := newMediaEnv(t, api.Options{})
	b := env.createCached(t, "https://example.com/old-media", "Old media")
	// A file left behind by an older version that did not clean up on delete.
	expectStatus(t, env.request(t, http.MethodDelete, "/api/bookmarks/"+b.ID, nil, true), http.StatusNoContent)
	if err := writeFile(dir, b.ID+".cover", tinyPNG); err != nil {
		t.Fatal(err)
	}
	if got := len(mediaFiles(t, dir)); got != 1 {
		t.Fatalf("leftover files = %d, want 1", got)
	}

	result, err := env.api.PurgeExpired(context.Background(), time.Now().Add(100*24*time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	if result.Bookmarks < 1 {
		t.Fatalf("purge = %+v", result)
	}
	if left := mediaFiles(t, dir); len(left) != 0 {
		t.Fatalf("files after purge = %v", left)
	}
}

// Pairing is throttled per client address and in total.

func pairAttempt(t *testing.T, env *testEnv, code, forwardedFor string) (int, string) {
	t.Helper()
	body, _ := json.Marshal(map[string]string{"code": code, "name": "Guess", "browser": "Chrome", "platform": "Linux"})
	request, err := http.NewRequest(http.MethodPost, env.server.URL+"/api/devices/pair", bytes.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	request.Header.Set("Content-Type", "application/json")
	if forwardedFor != "" {
		request.Header.Set("X-Forwarded-For", forwardedFor)
	}
	response, err := http.DefaultClient.Do(request)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	return response.StatusCode, response.Header.Get("Retry-After")
}

func freshCode(t *testing.T, env *testEnv) string {
	t.Helper()
	return decode[struct {
		Code string `json:"code"`
	}](t, env.request(t, http.MethodPost, "/api/devices/pairing-code", map[string]string{}, true)).Code
}

func wrongCode(right string, i int) string {
	n, _ := strconv.Atoi(right)
	return strconv.Itoa(100000 + (n+1+i)%900000)
}

func TestPairingLocksOutAClientAfterWrongCodes(t *testing.T) {
	env := newEnv(t)
	code := freshCode(t, env)
	for i := 0; i < auth.MaxPairFailuresPerClient; i++ {
		if status, _ := pairAttempt(t, env, wrongCode(code, i), ""); status != http.StatusNotFound {
			t.Fatalf("attempt %d status = %d, want 404", i+1, status)
		}
	}
	// Even the right code is refused while locked out.
	status, retry := pairAttempt(t, env, code, "")
	if status != http.StatusTooManyRequests {
		t.Fatalf("locked-out status = %d, want 429", status)
	}
	seconds, err := strconv.Atoi(retry)
	if err != nil || seconds <= 0 || seconds > int(auth.PairWindow.Seconds())+1 {
		t.Fatalf("Retry-After = %q", retry)
	}
}

func TestSuccessfulPairingResetsTheClient(t *testing.T) {
	env := newEnv(t)
	for i := 0; i < auth.MaxPairFailuresPerClient-1; i++ {
		pairAttempt(t, env, "999999", "")
	}
	if status, _ := pairAttempt(t, env, freshCode(t, env), ""); status != http.StatusCreated {
		t.Fatalf("right code status = %d", status)
	}
	if status, _ := pairAttempt(t, env, "999999", ""); status != http.StatusNotFound {
		t.Fatalf("count was not reset: status %d", status)
	}
}

func TestPairingStopsGuessingSpreadOverManyAddresses(t *testing.T) {
	env := newEnvWithConfig(t, func(cfg *config.Config) { cfg.TrustProxy = true })
	code := freshCode(t, env)
	for i := 0; i < auth.MaxPairFailuresTotal; i++ {
		// A different address every time, so the per-client limit never trips.
		address := "203.0.113." + strconv.Itoa(i+1)
		if status, _ := pairAttempt(t, env, wrongCode(code, i), address); status != http.StatusNotFound {
			t.Fatalf("attempt %d status = %d, want 404", i+1, status)
		}
	}
	if status, _ := pairAttempt(t, env, code, "198.51.100.7"); status != http.StatusTooManyRequests {
		t.Fatalf("status after %d spread failures = %d, want 429", auth.MaxPairFailuresTotal, status)
	}
}

func TestMalformedPairingCodesDoNotCount(t *testing.T) {
	env := newEnv(t)
	for i := 0; i < auth.MaxPairFailuresPerClient+2; i++ {
		if status, _ := pairAttempt(t, env, "12", ""); status != http.StatusBadRequest {
			t.Fatalf("status = %d, want 400", status)
		}
	}
	if status, _ := pairAttempt(t, env, freshCode(t, env), ""); status != http.StatusCreated {
		t.Fatalf("right code after malformed ones = %d", status)
	}
}

func writeFile(dir, name string, data []byte) error {
	return os.WriteFile(filepath.Join(dir, name), data, 0o600)
}
