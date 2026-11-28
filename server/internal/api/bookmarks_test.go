package api_test

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/url"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/astralsync/astralsync/server/internal/meta"
)

type bookmarkJSON struct {
	ID          string `json:"id"`
	Title       string `json:"title"`
	URL         string `json:"url"`
	SiteName    string `json:"siteName"`
	Description string `json:"description"`
	FaviconURL  string `json:"faviconUrl"`
	CoverURL    string `json:"coverUrl"`
	FolderID    string `json:"folderId"`
	FolderName  string `json:"folderName"`
	Version     int    `json:"version"`
	Tags        []struct {
		Name   string `json:"name"`
		Source string `json:"source"`
	} `json:"tags"`
}

type bookmarkEnvelope struct {
	Bookmark bookmarkJSON `json:"bookmark"`
	Created  bool         `json:"created"`
}

type listEnvelope struct {
	Bookmarks []bookmarkJSON `json:"bookmarks"`
	Folders   []struct {
		ID         string `json:"id"`
		Name       string `json:"name"`
		SystemKind string `json:"systemKind"`
	} `json:"folders"`
	Total int `json:"total"`
}

func (e *testEnv) createBookmark(t *testing.T, url, title string) bookmarkJSON {
	t.Helper()
	body := map[string]string{"url": url}
	if title != "" {
		body["title"] = title
	}
	response := e.request(t, http.MethodPost, "/api/bookmarks", body, true)
	if response.StatusCode != http.StatusCreated {
		t.Fatalf("create %s status = %d", url, response.StatusCode)
	}
	return decode[bookmarkEnvelope](t, response).Bookmark
}

func (e *testEnv) list(t *testing.T, query string) listEnvelope {
	t.Helper()
	response := e.request(t, http.MethodGet, "/api/bookmarks"+query, nil, false)
	if response.StatusCode != http.StatusOK {
		t.Fatalf("list %q status = %d", query, response.StatusCode)
	}
	return decode[listEnvelope](t, response)
}

// waitFor polls until cond is true. Metadata enrichment runs in a goroutine.
func waitFor(t *testing.T, what string, cond func() bool) {
	t.Helper()
	deadline := time.Now().Add(3 * time.Second)
	for time.Now().Before(deadline) {
		if cond() {
			return
		}
		time.Sleep(20 * time.Millisecond)
	}
	t.Fatalf("timed out waiting for %s", what)
}

func (e *testEnv) get(t *testing.T, id string) (int, bookmarkJSON) {
	t.Helper()
	response := e.request(t, http.MethodGet, "/api/bookmarks/"+id, nil, false)
	if response.StatusCode != http.StatusOK {
		response.Body.Close()
		return response.StatusCode, bookmarkJSON{}
	}
	return response.StatusCode, decode[bookmarkEnvelope](t, response).Bookmark
}

func TestLoginRejectsBadCredentials(t *testing.T) {
	env := newEnv(t)
	post := func(payload any) int {
		body, _ := json.Marshal(payload)
		response, err := http.Post(env.server.URL+"/api/auth/login", "application/json", bytes.NewReader(body))
		if err != nil {
			t.Fatal(err)
		}
		defer response.Body.Close()
		return response.StatusCode
	}

	cases := []struct {
		name    string
		payload any
		want    int
	}{
		{"wrong password", map[string]string{"email": "test@example.com", "password": "nope"}, http.StatusUnauthorized},
		{"unknown email", map[string]string{"email": "other@example.com", "password": "test-password"}, http.StatusUnauthorized},
		{"email is case-insensitive", map[string]string{"email": " TEST@Example.com ", "password": "test-password"}, http.StatusOK},
		{"missing password", map[string]string{"email": "test@example.com"}, http.StatusBadRequest},
		{"missing email", map[string]string{"password": "test-password"}, http.StatusBadRequest},
		{"legacy token body", map[string]string{"token": "test-owner-token"}, http.StatusBadRequest},
	}
	for _, tc := range cases {
		if got := post(tc.payload); got != tc.want {
			t.Errorf("%s: status = %d, want %d", tc.name, got, tc.want)
		}
	}
}

func TestUpdateBookmark(t *testing.T) {
	env := newEnv(t)
	created := env.createBookmark(t, "https://example.com/edit-me", "Original")

	folders := env.list(t, "").Folders
	var barID string
	for _, f := range folders {
		if f.SystemKind == "bar" {
			barID = f.ID
		}
	}
	if barID == "" {
		t.Fatal("seed has no bookmarks bar folder")
	}

	patch := map[string]any{
		"title":       "  Renamed  ",
		"description": "My notes",
		"folderId":    barID,
		"tags":        []map[string]string{{"name": "alpha", "source": "manual"}, {"name": " beta "}, {"name": ""}},
	}

	// CSRF is required for web sessions.
	noCSRF := env.request(t, http.MethodPatch, "/api/bookmarks/"+created.ID, patch, false)
	if noCSRF.StatusCode != http.StatusForbidden {
		t.Fatalf("patch without csrf = %d", noCSRF.StatusCode)
	}
	noCSRF.Body.Close()

	response := env.request(t, http.MethodPatch, "/api/bookmarks/"+created.ID, patch, true)
	if response.StatusCode != http.StatusOK {
		t.Fatalf("patch status = %d", response.StatusCode)
	}
	updated := decode[bookmarkEnvelope](t, response).Bookmark
	if updated.Title != "Renamed" || updated.Description != "My notes" || updated.FolderID != barID {
		t.Fatalf("updated = %+v", updated)
	}
	names := []string{}
	for _, tag := range updated.Tags {
		names = append(names, tag.Name)
	}
	if strings.Join(names, ",") != "alpha,beta" {
		t.Fatalf("tags = %v, want [alpha beta] (blank dropped, trimmed)", names)
	}

	// Replacing tags removes the old ones.
	patch["tags"] = []map[string]string{{"name": "gamma"}}
	replaced := decode[bookmarkEnvelope](t, env.request(t, http.MethodPatch, "/api/bookmarks/"+created.ID, patch, true)).Bookmark
	if len(replaced.Tags) != 1 || replaced.Tags[0].Name != "gamma" {
		t.Fatalf("tags after replace = %+v", replaced.Tags)
	}
}

func TestBookmarkCarriesSiteName(t *testing.T) {
	env := newEnv(t)
	for url, want := range map[string]string{
		"https://my.exness.com/webterminal": "Exness",
		"http://10.27.3.228:44380/sap":      "10.27.3.228",
	} {
		created := env.createBookmark(t, url, "Site")
		if created.SiteName != want {
			t.Errorf("created %s: siteName = %q, want %q", url, created.SiteName, want)
		}
	}
	// The list carries it too, and it follows the URL, not the title.
	found := 0
	for _, b := range env.list(t, "").Bookmarks {
		if b.URL == "https://my.exness.com/webterminal" && b.SiteName == "Exness" {
			found++
		}
	}
	if found != 1 {
		t.Fatalf("list did not return the siteName (found %d)", found)
	}
}

func TestUpdateBookmarkValidation(t *testing.T) {
	env := newEnv(t)
	created := env.createBookmark(t, "https://example.com/validate", "Title")

	cases := []struct {
		name string
		path string
		body map[string]any
		want int
	}{
		{"empty title", "/api/bookmarks/" + created.ID, map[string]any{"title": "  ", "folderId": ""}, http.StatusBadRequest},
		{"title too long", "/api/bookmarks/" + created.ID, map[string]any{"title": strings.Repeat("a", 1025), "folderId": ""}, http.StatusBadRequest},
		{"description too long", "/api/bookmarks/" + created.ID, map[string]any{"title": "ok", "description": strings.Repeat("a", 4097), "folderId": ""}, http.StatusBadRequest},
		{"unknown folder", "/api/bookmarks/" + created.ID, map[string]any{"title": "ok", "folderId": "does-not-exist"}, http.StatusNotFound},
		{"unknown bookmark", "/api/bookmarks/does-not-exist", map[string]any{"title": "ok", "folderId": ""}, http.StatusNotFound},
		{"unknown field", "/api/bookmarks/" + created.ID, map[string]any{"title": "ok", "bogus": 1}, http.StatusBadRequest},
	}
	for _, tc := range cases {
		response := env.request(t, http.MethodPatch, tc.path, tc.body, true)
		if response.StatusCode != tc.want {
			t.Errorf("%s: status = %d, want %d", tc.name, response.StatusCode, tc.want)
		}
		response.Body.Close()
	}
}

func TestDeleteBookmarkAllowsResave(t *testing.T) {
	env := newEnv(t)
	created := env.createBookmark(t, "https://example.com/delete-me", "Delete me")

	noCSRF := env.request(t, http.MethodDelete, "/api/bookmarks/"+created.ID, nil, false)
	if noCSRF.StatusCode != http.StatusForbidden {
		t.Fatalf("delete without csrf = %d", noCSRF.StatusCode)
	}
	noCSRF.Body.Close()

	response := env.request(t, http.MethodDelete, "/api/bookmarks/"+created.ID, nil, true)
	if response.StatusCode != http.StatusNoContent {
		t.Fatalf("delete status = %d", response.StatusCode)
	}
	response.Body.Close()

	if status, _ := env.get(t, created.ID); status != http.StatusNotFound {
		t.Fatalf("get after delete = %d", status)
	}
	for _, b := range env.list(t, "").Bookmarks {
		if b.ID == created.ID {
			t.Fatal("deleted bookmark still listed")
		}
	}

	again := env.request(t, http.MethodDelete, "/api/bookmarks/"+created.ID, nil, true)
	if again.StatusCode != http.StatusNotFound {
		t.Fatalf("second delete = %d", again.StatusCode)
	}
	again.Body.Close()

	// The partial unique index only covers live rows, so the URL can return.
	resaved := env.createBookmark(t, "https://example.com/delete-me", "Delete me")
	if resaved.ID == created.ID {
		t.Fatal("re-save reused the deleted row")
	}
}

func TestBulkDelete(t *testing.T) {
	env := newEnv(t)
	a := env.createBookmark(t, "https://example.com/bulk-a", "A")
	b := env.createBookmark(t, "https://example.com/bulk-b", "B")
	keep := env.createBookmark(t, "https://example.com/bulk-keep", "Keep")
	before := env.list(t, "").Total

	bulk := func(ids []string) (int, int) {
		response := env.request(t, http.MethodPost, "/api/bookmarks/bulk-delete", map[string]any{"ids": ids}, true)
		defer response.Body.Close()
		var out struct {
			Deleted int `json:"deleted"`
		}
		_ = json.NewDecoder(response.Body).Decode(&out)
		return response.StatusCode, out.Deleted
	}

	// Unknown ids are skipped and not counted; duplicates delete once.
	status, deleted := bulk([]string{a.ID, b.ID, "ghost", a.ID})
	if status != http.StatusOK || deleted != 2 {
		t.Fatalf("bulk = %d deleted=%d, want 200/2", status, deleted)
	}
	if got := env.list(t, "").Total; got != before-2 {
		t.Fatalf("total = %d, want %d", got, before-2)
	}
	if code, _ := env.get(t, keep.ID); code != http.StatusOK {
		t.Fatal("unselected bookmark was deleted")
	}

	if status, _ := bulk(nil); status != http.StatusBadRequest {
		t.Errorf("empty ids = %d, want 400", status)
	}
	tooMany := make([]string, 201)
	for i := range tooMany {
		tooMany[i] = "x"
	}
	if status, _ := bulk(tooMany); status != http.StatusBadRequest {
		t.Errorf("201 ids = %d, want 400", status)
	}

	noCSRF := env.request(t, http.MethodPost, "/api/bookmarks/bulk-delete", map[string]any{"ids": []string{keep.ID}}, false)
	if noCSRF.StatusCode != http.StatusForbidden {
		t.Errorf("bulk without csrf = %d", noCSRF.StatusCode)
	}
	noCSRF.Body.Close()
}

func TestSortOrders(t *testing.T) {
	env := newEnv(t)
	titles := func(sort string) []string {
		out := []string{}
		for _, b := range env.list(t, "?sort="+sort).Bookmarks {
			out = append(out, strings.ToLower(b.Title))
		}
		return out
	}

	asc := titles("title_asc")
	desc := titles("title_desc")
	if len(asc) < 2 || len(asc) != len(desc) {
		t.Fatalf("unexpected sizes asc=%d desc=%d", len(asc), len(desc))
	}
	for i := 1; i < len(asc); i++ {
		if asc[i-1] > asc[i] {
			t.Fatalf("title_asc out of order at %d: %q > %q", i, asc[i-1], asc[i])
		}
		if desc[i-1] < desc[i] {
			t.Fatalf("title_desc out of order at %d: %q < %q", i, desc[i-1], desc[i])
		}
	}

	oldest := env.list(t, "?sort=oldest").Bookmarks
	newest := env.list(t, "").Bookmarks
	if len(oldest) == 0 || oldest[0].ID == newest[0].ID {
		t.Fatal("oldest and default sort returned the same first item")
	}

	// An unknown sort key must fall back safely, not error or reach SQL.
	response := env.request(t, http.MethodGet, "/api/bookmarks?sort="+url.QueryEscape("title; DROP TABLE bookmarks"), nil, false)
	if response.StatusCode != http.StatusOK {
		t.Fatalf("bad sort status = %d", response.StatusCode)
	}
	response.Body.Close()
	if env.list(t, "").Total == 0 {
		t.Fatal("bookmarks vanished after hostile sort value")
	}
}

func TestSearchMatchesDescription(t *testing.T) {
	env := newEnv(t)
	created := env.createBookmark(t, "https://example.com/describe", "Plain")
	patch := map[string]any{"title": "Plain", "description": "zebrafish habitat notes", "folderId": ""}
	response := env.request(t, http.MethodPatch, "/api/bookmarks/"+created.ID, patch, true)
	response.Body.Close()

	result := env.list(t, "?q=zebrafish")
	if result.Total != 1 || result.Bookmarks[0].ID != created.ID {
		t.Fatalf("search by description = %+v", result.Bookmarks)
	}
}

func TestCreateEnrichesMetadataInBackground(t *testing.T) {
	env := newEnv(t)

	// No title supplied: the auto-generated host title is replaced.
	auto := env.createBookmark(t, "https://example.com/auto", "")
	waitFor(t, "metadata and images", func() bool {
		_, b := env.get(t, auto.ID)
		return b.CoverURL != "" && b.FaviconURL != ""
	})
	_, got := env.get(t, auto.ID)
	if got.Title != "Fetched title" || got.Description != "Fetched description" {
		t.Fatalf("enriched = %+v", got)
	}
	// Images are served from this server, never hotlinked from the source site.
	if !strings.HasPrefix(got.CoverURL, "/api/bookmarks/"+auto.ID+"/cover") ||
		!strings.HasPrefix(got.FaviconURL, "/api/bookmarks/"+auto.ID+"/favicon") {
		t.Fatalf("image urls = %q, %q", got.CoverURL, got.FaviconURL)
	}
	if strings.Contains(got.CoverURL+got.FaviconURL, "stub.test") {
		t.Fatal("remote image URL leaked to the client")
	}

	// A title the user supplied must never be overwritten by the page title.
	named := env.createBookmark(t, "https://example.com/named", "My own title")
	waitFor(t, "metadata", func() bool {
		_, b := env.get(t, named.ID)
		return b.CoverURL != ""
	})
	_, got = env.get(t, named.ID)
	if got.Title != "My own title" {
		t.Fatalf("user title overwritten: %q", got.Title)
	}
}

func TestEnrichmentFailureLeavesBookmarkIntact(t *testing.T) {
	var calls atomic.Int32
	env := newEnvWithFetcher(t, func(context.Context, string) (meta.Page, error) {
		calls.Add(1)
		return meta.Page{}, context.DeadlineExceeded
	})
	created := env.createBookmark(t, "https://example.com/unreachable", "Keep me")
	waitFor(t, "fetch attempt", func() bool { return calls.Load() > 0 })

	_, got := env.get(t, created.ID)
	if got.Title != "Keep me" || got.CoverURL != "" {
		t.Fatalf("bookmark changed after failed fetch: %+v", got)
	}
}

func TestDuplicateCreateDoesNotRefetch(t *testing.T) {
	var calls atomic.Int32
	env := newEnvWithFetcher(t, func(context.Context, string) (meta.Page, error) {
		calls.Add(1)
		return meta.Page{CoverURL: "https://stub.test/c.png"}, nil
	})
	first := env.createBookmark(t, "https://example.com/once", "Once")
	waitFor(t, "first fetch", func() bool { return calls.Load() == 1 })

	dup := env.request(t, http.MethodPost, "/api/bookmarks", map[string]string{"url": "https://example.com/once#frag"}, true)
	if dup.StatusCode != http.StatusOK {
		t.Fatalf("duplicate status = %d", dup.StatusCode)
	}
	if decode[bookmarkEnvelope](t, dup).Bookmark.ID != first.ID {
		t.Fatal("duplicate created a new row")
	}
	time.Sleep(150 * time.Millisecond)
	if calls.Load() != 1 {
		t.Fatalf("fetch calls = %d, want 1", calls.Load())
	}
}

func TestFetchMetadataEndpoint(t *testing.T) {
	var calls atomic.Int32
	env := newEnvWithFetcher(t, func(context.Context, string) (meta.Page, error) {
		calls.Add(1)
		return meta.Page{Description: "refreshed"}, nil
	})
	created := env.createBookmark(t, "https://example.com/refresh", "Refresh")
	waitFor(t, "initial fetch", func() bool { return calls.Load() == 1 })

	response := env.request(t, http.MethodPost, "/api/bookmarks/"+created.ID+"/fetch-metadata", map[string]string{}, true)
	if response.StatusCode != http.StatusAccepted {
		t.Fatalf("fetch-metadata status = %d", response.StatusCode)
	}
	response.Body.Close()
	waitFor(t, "second fetch", func() bool { return calls.Load() == 2 })

	missing := env.request(t, http.MethodPost, "/api/bookmarks/nope/fetch-metadata", map[string]string{}, true)
	if missing.StatusCode != http.StatusNotFound {
		t.Fatalf("missing bookmark = %d", missing.StatusCode)
	}
	missing.Body.Close()
}

func TestBlockedFetchStillStoresPartialResult(t *testing.T) {
	var calls atomic.Int32
	env := newEnvWithFetcher(t, func(context.Context, string) (meta.Page, error) {
		calls.Add(1)
		return meta.Page{FaviconURL: "https://stub.test/favicon.ico"}, meta.ErrBlocked
	})
	created := env.createBookmark(t, "https://example.com/blocked", "Keep my title")
	waitFor(t, "favicon from partial result", func() bool {
		_, b := env.get(t, created.ID)
		return b.FaviconURL != ""
	})
	_, got := env.get(t, created.ID)
	if got.Title != "Keep my title" || got.CoverURL != "" {
		t.Fatalf("blocked fetch altered the bookmark: %+v", got)
	}
}
