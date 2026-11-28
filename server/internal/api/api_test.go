package api_test

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/png"
	"io"
	"log/slog"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/astralsync/astralsync/server/internal/api"
	"github.com/astralsync/astralsync/server/internal/auth"
	"github.com/astralsync/astralsync/server/internal/config"
	"github.com/astralsync/astralsync/server/internal/media"
	"github.com/astralsync/astralsync/server/internal/meta"
	"github.com/astralsync/astralsync/server/internal/store"
)

// logBuffer collects the server's log output for tests.
type logBuffer struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (b *logBuffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.Write(p)
}

func (b *logBuffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.String()
}

type testEnv struct {
	logs   *logBuffer
	api    *api.Server
	server *httptest.Server
	client *http.Client
	csrf   string
}

// stubFetcher returns canned metadata and never touches the network.
func stubFetcher(_ context.Context, rawURL string) (meta.Page, error) {
	return meta.Page{
		Title:       "Fetched title",
		Description: "Fetched description",
		FaviconURL:  "https://stub.test/favicon.ico",
		CoverURL:    "https://stub.test/cover.png",
	}, nil
}

// tinyPNG is a real 2x2 PNG served by the stub image fetcher. Covers are
// decoded and re-encoded, so it must be a genuine image.
var tinyPNG = func() []byte {
	img := image.NewNRGBA(image.Rect(0, 0, 2, 2))
	for i := range img.Pix {
		img.Pix[i] = 0xcc
	}
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		panic(err)
	}
	return buf.Bytes()
}()

func stubImageFetcher(_ context.Context, rawURL string, _ int64) (meta.Image, error) {
	return meta.Image{Data: tinyPNG, MIME: "image/png"}, nil
}

func newEnv(t *testing.T) *testEnv {
	t.Helper()
	return newEnvWithOptions(t, api.Options{})
}

func newEnvWithFetcher(t *testing.T, fetch api.Fetcher) *testEnv {
	t.Helper()
	return newEnvWithOptions(t, api.Options{Fetch: fetch})
}

// newEnvWithOptions fills in offline defaults: a stub page fetcher, a stub
// image fetcher, and a media directory inside the test's temp dir.
func newEnvWithOptions(t *testing.T, opts api.Options) *testEnv {
	t.Helper()
	if opts.Fetch == nil {
		opts.Fetch = stubFetcher
	}
	if opts.FetchImage == nil {
		opts.FetchImage = stubImageFetcher
	}
	if opts.BackfillPause == 0 {
		opts.BackfillPause = time.Nanosecond
	}
	if opts.Media == nil {
		cache, err := media.New(filepath.Join(t.TempDir(), "media"))
		if err != nil {
			t.Fatal(err)
		}
		opts.Media = cache
	}
	return buildEnv(t, opts)
}

// newEnvWithConfig is newEnv with changes applied to the server config.
func newEnvWithConfig(t *testing.T, change func(*config.Config)) *testEnv {
	t.Helper()
	cache, err := media.New(filepath.Join(t.TempDir(), "media"))
	if err != nil {
		t.Fatal(err)
	}
	return buildEnv(t, api.Options{
		Fetch: stubFetcher, FetchImage: stubImageFetcher, Media: cache, BackfillPause: time.Nanosecond,
	}, change)
}

func buildEnv(t *testing.T, opts api.Options, tweak ...func(*config.Config)) *testEnv {
	t.Helper()
	st, err := store.Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = st.Close() })

	if err := st.Migrate(context.Background()); err != nil {
		t.Fatal(err)
	}
	if err := st.Seed(context.Background()); err != nil {
		t.Fatal(err)
	}

	passwordHash, err := auth.HashPassword("test-password")
	if err != nil {
		t.Fatal(err)
	}
	if err := st.EnsureOwnerCredentials(context.Background(), "test@example.com", passwordHash); err != nil {
		t.Fatal(err)
	}

	cfg := config.Config{
		OwnerEmail:           "test@example.com",
		OwnerPassword:        "test-password",
		PublicURL:            "http://example.com",
		HistoryRetentionDays: 30,
		CORSOrigins:          []string{"http://localhost:4321"},
	}
	for _, change := range tweak {
		change(&cfg)
	}
	manager := auth.NewManager(st, false)
	logs := &logBuffer{}
	logger := slog.New(slog.NewTextHandler(logs, &slog.HandlerOptions{Level: slog.LevelDebug}))
	apiServer := api.NewServer(cfg, st, manager, logger, nil, opts)
	server := httptest.NewServer(apiServer.Handler())
	// Cleanups run last-in first-out: the HTTP server closes first, then the
	// cover and icon fetches that requests started are awaited, and only then
	// does the store close and the temp dirs (database, media) go away.
	t.Cleanup(apiServer.Wait)
	t.Cleanup(server.Close)

	jar, err := cookiejar.New(nil)
	if err != nil {
		t.Fatal(err)
	}
	env := &testEnv{api: apiServer, server: server, client: &http.Client{Jar: jar}, logs: logs}
	env.login(t)
	return env
}

func (e *testEnv) login(t *testing.T) {
	t.Helper()
	body, _ := json.Marshal(map[string]string{"email": "test@example.com", "password": "test-password"})
	response, err := e.client.Post(e.server.URL+"/api/auth/login", "application/json", bytes.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		payload, _ := io.ReadAll(response.Body)
		t.Fatalf("login status %d: %s", response.StatusCode, payload)
	}
	var me struct {
		CSRFToken string `json:"csrfToken"`
		Owner     struct {
			Name string `json:"name"`
		} `json:"owner"`
	}
	if err := json.NewDecoder(response.Body).Decode(&me); err != nil {
		t.Fatal(err)
	}
	if me.CSRFToken == "" || me.Owner.Name == "" {
		t.Fatalf("unexpected me response: %+v", me)
	}
	e.csrf = me.CSRFToken
}

func (e *testEnv) request(t *testing.T, method, path string, body any, csrf bool) *http.Response {
	t.Helper()
	var reader io.Reader
	if body != nil {
		payload, err := json.Marshal(body)
		if err != nil {
			t.Fatal(err)
		}
		reader = bytes.NewReader(payload)
	}
	request, err := http.NewRequest(method, e.server.URL+path, reader)
	if err != nil {
		t.Fatal(err)
	}
	if body != nil {
		request.Header.Set("Content-Type", "application/json")
	}
	if csrf {
		request.Header.Set("X-CSRF-Token", e.csrf)
	}
	response, err := e.client.Do(request)
	if err != nil {
		t.Fatal(err)
	}
	return response
}

func decode[T any](t *testing.T, response *http.Response) T {
	t.Helper()
	defer response.Body.Close()
	var value T
	if err := json.NewDecoder(response.Body).Decode(&value); err != nil {
		t.Fatal(err)
	}
	return value
}

func TestLoginAndMe(t *testing.T) {
	env := newEnv(t)

	response := env.request(t, http.MethodGet, "/api/auth/me", nil, false)
	if response.StatusCode != http.StatusOK {
		t.Fatalf("me status = %d", response.StatusCode)
	}
	me := decode[struct {
		Owner struct {
			Name string `json:"name"`
		} `json:"owner"`
		CSRFToken string `json:"csrfToken"`
	}](t, response)
	if me.Owner.Name != "Owner" || me.CSRFToken == "" {
		t.Fatalf("me = %+v", me)
	}
}

func TestBookmarksRequireAuthAndCSRF(t *testing.T) {
	env := newEnv(t)

	// Use the real server with a fresh client that has no cookie jar.
	client := &http.Client{}
	response, err := client.Do(mustRequest(t, env.server.URL+"/api/bookmarks"))
	if err != nil {
		t.Fatal(err)
	}
	if response.StatusCode != http.StatusUnauthorized {
		t.Fatalf("unauthenticated status = %d", response.StatusCode)
	}
	withoutCSRF := env.request(t, http.MethodPost, "/api/bookmarks", map[string]string{
		"url": "https://example.com/no-csrf",
	}, false)
	if withoutCSRF.StatusCode != http.StatusForbidden {
		t.Fatalf("missing csrf status = %d", withoutCSRF.StatusCode)
	}
	withoutCSRF.Body.Close()

	withCSRF := env.request(t, http.MethodPost, "/api/bookmarks", map[string]string{
		"url": "https://example.com/with-csrf",
	}, true)
	if withCSRF.StatusCode != http.StatusCreated {
		payload, _ := io.ReadAll(withCSRF.Body)
		t.Fatalf("create status = %d: %s", withCSRF.StatusCode, payload)
	}
	created := decode[struct {
		Created  bool `json:"created"`
		Bookmark struct {
			FolderName string `json:"folderName"`
			Title      string `json:"title"`
		} `json:"bookmark"`
	}](t, withCSRF)
	if !created.Created || created.Bookmark.FolderName != "Inbox" {
		t.Fatalf("created = %+v", created)
	}
	if created.Bookmark.Title != "example.com" {
		t.Fatalf("title = %q", created.Bookmark.Title)
	}
}

func TestDuplicateShareIsIdempotent(t *testing.T) {
	env := newEnv(t)
	input := map[string]string{"url": "https://example.com/article#section", "title": "Article"}

	first := env.request(t, http.MethodPost, "/api/bookmarks", input, true)
	if first.StatusCode != http.StatusCreated {
		t.Fatalf("first status = %d", first.StatusCode)
	}
	first.Body.Close()

	second := env.request(t, http.MethodPost, "/api/bookmarks", input, true)
	if second.StatusCode != http.StatusOK {
		t.Fatalf("second status = %d", second.StatusCode)
	}
	result := decode[struct {
		Created bool `json:"created"`
	}](t, second)
	if result.Created {
		t.Fatal("duplicate share created a second bookmark")
	}
}

func TestPairingProducesBearerAccess(t *testing.T) {
	env := newEnv(t)

	response := env.request(t, http.MethodPost, "/api/devices/pairing-code", map[string]string{}, true)
	if response.StatusCode != http.StatusCreated {
		payload, _ := io.ReadAll(response.Body)
		t.Fatalf("pairing code status = %d: %s", response.StatusCode, payload)
	}
	code := decode[struct {
		Code string `json:"code"`
	}](t, response)
	if len(code.Code) != 6 {
		t.Fatalf("code = %q", code.Code)
	}

	pairResponse := env.request(t, http.MethodPost, "/api/devices/pair", map[string]string{
		"code":     code.Code,
		"name":     "Chrome on Linux",
		"browser":  "Chrome",
		"platform": "Linux",
	}, false)
	if pairResponse.StatusCode != http.StatusCreated {
		payload, _ := io.ReadAll(pairResponse.Body)
		t.Fatalf("pair status = %d: %s", pairResponse.StatusCode, payload)
	}
	pair := decode[struct {
		APIKey string `json:"apiKey"`
	}](t, pairResponse)
	if !strings.HasPrefix(pair.APIKey, "st_") {
		t.Fatalf("api key = %q", pair.APIKey)
	}

	request, _ := http.NewRequest(http.MethodGet, env.server.URL+"/api/overview", nil)
	request.Header.Set("Authorization", "Bearer "+pair.APIKey)
	bearerResponse, err := http.DefaultClient.Do(request)
	if err != nil {
		t.Fatal(err)
	}
	if bearerResponse.StatusCode != http.StatusOK {
		t.Fatalf("bearer overview status = %d", bearerResponse.StatusCode)
	}
	bearerResponse.Body.Close()

	// Extension requests can carry the dashboard cookie for the same host. A
	// valid bearer key must still win and must not require CSRF.
	payload, _ := json.Marshal(map[string]string{"url": "https://example.com/device-with-cookie"})
	precedenceRequest, _ := http.NewRequest(
		http.MethodPost, env.server.URL+"/api/bookmarks", bytes.NewReader(payload),
	)
	precedenceRequest.Header.Set("Content-Type", "application/json")
	precedenceRequest.Header.Set("Authorization", "Bearer "+pair.APIKey)
	precedenceResponse, err := env.client.Do(precedenceRequest)
	if err != nil {
		t.Fatal(err)
	}
	if precedenceResponse.StatusCode != http.StatusCreated {
		body, _ := io.ReadAll(precedenceResponse.Body)
		t.Fatalf("bearer with cookie status = %d: %s", precedenceResponse.StatusCode, body)
	}
	precedenceResponse.Body.Close()

	// An invalid bearer must not fall back to a valid cookie.
	badRequest, _ := http.NewRequest(http.MethodGet, env.server.URL+"/api/overview", nil)
	badRequest.Header.Set("Authorization", "Bearer st_not-a-real-key")
	badResponse, err := env.client.Do(badRequest)
	if err != nil {
		t.Fatal(err)
	}
	if badResponse.StatusCode != http.StatusUnauthorized {
		t.Fatalf("invalid bearer with cookie status = %d", badResponse.StatusCode)
	}
	badResponse.Body.Close()

	reused := env.request(t, http.MethodPost, "/api/devices/pair", map[string]string{
		"code": code.Code,
		"name": "Second browser",
	}, false)
	if reused.StatusCode != http.StatusNotFound {
		t.Fatalf("reused code status = %d", reused.StatusCode)
	}
	reused.Body.Close()
}

func TestDeviceSyncHistoryTabsAndSnapshot(t *testing.T) {
	env := newEnv(t)

	codeResponse := env.request(t, http.MethodPost, "/api/devices/pairing-code", map[string]string{}, true)
	code := decode[struct {
		Code string `json:"code"`
	}](t, codeResponse)

	pairResponse := env.request(t, http.MethodPost, "/api/devices/pair", map[string]string{
		"code":     code.Code,
		"name":     "Sync test browser",
		"browser":  "Chrome",
		"platform": "Linux",
	}, false)
	pair := decode[struct {
		APIKey string `json:"apiKey"`
	}](t, pairResponse)

	deviceRequest := func(method, path string, body any) *http.Response {
		t.Helper()
		var reader io.Reader
		if body != nil {
			payload, err := json.Marshal(body)
			if err != nil {
				t.Fatal(err)
			}
			reader = bytes.NewReader(payload)
		}
		request, err := http.NewRequest(method, env.server.URL+path, reader)
		if err != nil {
			t.Fatal(err)
		}
		if body != nil {
			request.Header.Set("Content-Type", "application/json")
		}
		request.Header.Set("Authorization", "Bearer "+pair.APIKey)
		response, err := http.DefaultClient.Do(request)
		if err != nil {
			t.Fatal(err)
		}
		return response
	}

	snapshot := decode[struct {
		Bookmarks []struct {
			Title string `json:"title"`
		} `json:"bookmarks"`
		Cursor int64 `json:"cursor"`
	}](t, deviceRequest(http.MethodGet, "/api/sync/snapshot", nil))
	if len(snapshot.Bookmarks) < 8 {
		t.Fatalf("snapshot bookmarks = %d", len(snapshot.Bookmarks))
	}

	visited := time.Now().UTC().Add(-time.Hour).Format(time.RFC3339)
	batch := map[string]any{
		"events": []map[string]string{
			{"url": "https://example.com/sync-history-1", "title": "Sync History One", "visitedAt": visited},
			{"url": "https://example.com/sync-history-2", "title": "Sync History Two", "visitedAt": visited},
			{"url": "javascript:alert(1)", "title": "Invalid", "visitedAt": visited},
		},
	}
	firstHistory := decode[struct {
		Accepted int `json:"accepted"`
	}](t, deviceRequest(http.MethodPost, "/api/sync/history", batch))
	if firstHistory.Accepted != 2 {
		t.Fatalf("first history accepted = %d", firstHistory.Accepted)
	}
	secondHistory := decode[struct {
		Accepted int `json:"accepted"`
	}](t, deviceRequest(http.MethodPost, "/api/sync/history", batch))
	if secondHistory.Accepted != 0 {
		t.Fatalf("duplicate history accepted = %d", secondHistory.Accepted)
	}

	tabs := map[string]any{
		"complete": true,
		"tabs": []map[string]any{
			{"url": "https://example.com/sync-tab-1", "title": "Sync Tab One", "active": true},
			{"url": "https://example.com/sync-tab-2", "title": "Sync Tab Two"},
			{"url": "chrome://settings", "title": "Not HTTP"},
		},
	}
	firstTabs := decode[struct {
		Tabs int `json:"tabs"`
	}](t, deviceRequest(http.MethodPost, "/api/sync/tabs", tabs))
	if firstTabs.Tabs != 2 {
		t.Fatalf("first tabs = %d", firstTabs.Tabs)
	}

	tabs["tabs"] = []map[string]any{
		{"url": "https://example.com/sync-tab-3", "title": "Sync Tab Three", "active": true},
	}
	secondTabs := decode[struct {
		Tabs int `json:"tabs"`
	}](t, deviceRequest(http.MethodPost, "/api/sync/tabs", tabs))
	if secondTabs.Tabs != 1 {
		t.Fatalf("second tabs = %d", secondTabs.Tabs)
	}

	tabList := decode[struct {
		Tabs []struct {
			Title string `json:"title"`
		} `json:"tabs"`
	}](t, env.request(t, http.MethodGet, "/api/tabs", nil, false))
	foundOld := false
	foundNew := false
	for _, tab := range tabList.Tabs {
		if tab.Title == "Sync Tab One" {
			foundOld = true
		}
		if tab.Title == "Sync Tab Three" {
			foundNew = true
		}
	}
	if foundOld || !foundNew {
		t.Fatalf("tab snapshot replacement failed: old=%v new=%v", foundOld, foundNew)
	}

	history := decode[struct {
		Events []struct {
			Title string `json:"title"`
		} `json:"events"`
	}](t, env.request(t, http.MethodGet, "/api/history", nil, false))
	historyCount := 0
	for _, event := range history.Events {
		if strings.HasPrefix(event.Title, "Sync History") {
			historyCount++
		}
	}
	if historyCount != 2 {
		t.Fatalf("synced history count = %d", historyCount)
	}
}

func TestValidationAndSearch(t *testing.T) {
	env := newEnv(t)

	invalid := env.request(t, http.MethodPost, "/api/bookmarks", map[string]string{
		"url": "javascript:alert(1)",
	}, true)
	if invalid.StatusCode != http.StatusBadRequest {
		t.Fatalf("invalid url status = %d", invalid.StatusCode)
	}
	invalid.Body.Close()

	response := env.request(t, http.MethodGet, "/api/bookmarks?q=gobyexample", nil, false)
	if response.StatusCode != http.StatusOK {
		t.Fatalf("search status = %d", response.StatusCode)
	}
	result := decode[struct {
		Bookmarks []struct {
			Title string `json:"title"`
		} `json:"bookmarks"`
	}](t, response)
	if len(result.Bookmarks) == 0 {
		t.Fatal("seed search returned no bookmarks")
	}
}

func mustRequest(t *testing.T, url string) *http.Request {
	t.Helper()
	request, err := http.NewRequest(http.MethodGet, url, nil)
	if err != nil {
		t.Fatal(err)
	}
	return request
}
