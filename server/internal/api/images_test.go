package api_test

import (
	"bytes"
	"context"
	"errors"
	"image"
	"image/jpeg"
	"image/png"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"testing"

	"github.com/astralsync/astralsync/server/internal/api"
	"github.com/astralsync/astralsync/server/internal/media"
	"github.com/astralsync/astralsync/server/internal/meta"
	"github.com/astralsync/astralsync/server/internal/thumb"
)

func newMediaEnv(t *testing.T, opts api.Options) (*testEnv, string) {
	t.Helper()
	dir := filepath.Join(t.TempDir(), "media")
	cache, err := media.New(dir)
	if err != nil {
		t.Fatal(err)
	}
	opts.Media = cache
	return newEnvWithOptions(t, opts), dir
}

func mediaFiles(t *testing.T, dir string) []string {
	t.Helper()
	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	names := []string{}
	for _, entry := range entries {
		names = append(names, entry.Name())
	}
	return names
}

func (e *testEnv) createCached(t *testing.T, url, title string) bookmarkJSON {
	t.Helper()
	created := e.createBookmark(t, url, title)
	waitFor(t, "cached images", func() bool {
		_, b := e.get(t, created.ID)
		return b.CoverURL != "" && b.FaviconURL != ""
	})
	_, b := e.get(t, created.ID)
	return b
}

func TestCachedImageIsServedWithSafeHeaders(t *testing.T) {
	env, _ := newMediaEnv(t, api.Options{})
	bm := env.createCached(t, "https://example.com/pic", "Pic")

	response, err := env.client.Get(env.server.URL + bm.CoverURL)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	body, _ := io.ReadAll(response.Body)

	if response.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, %d bytes", response.StatusCode, len(body))
	}
	// A 2x2 image is far below 600x400, so it is stored as a JPEG card.
	cover, err := jpeg.Decode(bytes.NewReader(body))
	if err != nil {
		t.Fatalf("cover is not a JPEG: %v", err)
	}
	if b := cover.Bounds(); b.Dx() != thumb.CardWidth || b.Dy() != thumb.CardHeight {
		t.Fatalf("cover size = %v, want a card", b)
	}
	checks := map[string]string{
		"Content-Type":            "image/jpeg",
		"X-Content-Type-Options":  "nosniff",
		"Cache-Control":           "private, max-age=86400",
		"Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'",
	}
	for header, want := range checks {
		if got := response.Header.Get(header); got != want {
			t.Errorf("%s = %q, want %q", header, got, want)
		}
	}

	// The favicon route works the same way.
	// Favicons are stored as downloaded.
	favicon := env.request(t, http.MethodGet, bm.FaviconURL, nil, false)
	faviconBody, _ := io.ReadAll(favicon.Body)
	favicon.Body.Close()
	if favicon.StatusCode != http.StatusOK || !bytes.Equal(faviconBody, tinyPNG) {
		t.Fatalf("favicon status = %d, %d bytes", favicon.StatusCode, len(faviconBody))
	}
}

func TestCachedImageRequiresSignIn(t *testing.T) {
	env, _ := newMediaEnv(t, api.Options{})
	bm := env.createCached(t, "https://example.com/private", "Private")

	anonymous, err := http.Get(env.server.URL + bm.CoverURL)
	if err != nil {
		t.Fatal(err)
	}
	anonymous.Body.Close()
	if anonymous.StatusCode != http.StatusUnauthorized {
		t.Fatalf("anonymous status = %d, want 401", anonymous.StatusCode)
	}
}

func TestMissingImagesAre404(t *testing.T) {
	env, _ := newMediaEnv(t, api.Options{
		FetchImage: func(context.Context, string, int64) (meta.Image, error) {
			return meta.Image{}, meta.ErrNotImage
		},
	})
	bm := env.createBookmark(t, "https://example.com/no-images", "No images")
	waitFor(t, "enrichment to finish", func() bool {
		_, b := env.get(t, bm.ID)
		return b.Description != ""
	})

	_, got := env.get(t, bm.ID)
	if got.CoverURL != "" || got.FaviconURL != "" {
		t.Fatalf("urls for images that failed to download: %+v", got)
	}
	for _, path := range []string{
		"/api/bookmarks/" + bm.ID + "/cover",
		"/api/bookmarks/" + bm.ID + "/favicon",
		"/api/bookmarks/does-not-exist/cover",
	} {
		response := env.request(t, http.MethodGet, path, nil, false)
		if response.StatusCode != http.StatusNotFound {
			t.Errorf("%s status = %d, want 404", path, response.StatusCode)
		}
		response.Body.Close()
	}
}

func TestFaviconFallsBackToSiteRoot(t *testing.T) {
	var tried []string
	env, _ := newMediaEnv(t, api.Options{
		FetchImage: func(_ context.Context, url string, _ int64) (meta.Image, error) {
			tried = append(tried, url)
			if url == "https://example.com/favicon.ico" {
				return meta.Image{Data: tinyPNG, MIME: "image/png"}, nil
			}
			return meta.Image{}, errors.New("gone")
		},
	})
	bm := env.createBookmark(t, "https://example.com/deep/page", "Fallback")
	waitFor(t, "favicon", func() bool {
		_, b := env.get(t, bm.ID)
		return b.FaviconURL != ""
	})
	_, got := env.get(t, bm.ID)
	if got.CoverURL != "" {
		t.Fatalf("cover should have failed: %+v", got)
	}
	joined := strings.Join(tried, " ")
	if !strings.Contains(joined, "https://stub.test/favicon.ico") || !strings.Contains(joined, "https://example.com/favicon.ico") {
		t.Fatalf("tried = %v", tried)
	}
}

func TestDeletingRemovesCachedFiles(t *testing.T) {
	env, dir := newMediaEnv(t, api.Options{})
	single := env.createCached(t, "https://example.com/one", "One")
	a := env.createCached(t, "https://example.com/two", "Two")
	b := env.createCached(t, "https://example.com/three", "Three")
	if got := len(mediaFiles(t, dir)); got != 6 {
		t.Fatalf("files before delete = %d, want 6", got)
	}

	response := env.request(t, http.MethodDelete, "/api/bookmarks/"+single.ID, nil, true)
	response.Body.Close()
	if got := len(mediaFiles(t, dir)); got != 4 {
		t.Fatalf("files after single delete = %d, want 4", got)
	}

	bulk := env.request(t, http.MethodPost, "/api/bookmarks/bulk-delete", map[string]any{"ids": []string{a.ID, b.ID}}, true)
	bulk.Body.Close()
	if left := mediaFiles(t, dir); len(left) != 0 {
		t.Fatalf("files after bulk delete = %v", left)
	}
}

func TestRefreshingMetadataDoesNotReorderLibrary(t *testing.T) {
	var calls atomic.Int32
	env, _ := newMediaEnv(t, api.Options{
		Fetch: func(context.Context, string) (meta.Page, error) {
			calls.Add(1)
			return meta.Page{Title: "Page title", Description: "d"}, nil
		},
	})
	older := env.createBookmark(t, "https://example.com/older", "Older")
	_ = env.createBookmark(t, "https://example.com/newer", "Newer")
	waitFor(t, "both fetched", func() bool { return calls.Load() == 2 })

	order := func() string {
		titles := []string{}
		for _, b := range env.list(t, "").Bookmarks[:2] {
			titles = append(titles, b.Title)
		}
		return strings.Join(titles, ",")
	}
	before := order()

	response := env.request(t, http.MethodPost, "/api/bookmarks/"+older.ID+"/fetch-metadata", map[string]string{}, true)
	response.Body.Close()
	waitFor(t, "refresh", func() bool { return calls.Load() == 3 })

	if after := order(); after != before {
		t.Fatalf("order changed after refresh: %q -> %q", before, after)
	}
}

func TestBackfillProcessesUnseenBookmarksOnce(t *testing.T) {
	var pageCalls atomic.Int32
	env, _ := newMediaEnv(t, api.Options{
		Fetch: func(context.Context, string) (meta.Page, error) {
			pageCalls.Add(1)
			return meta.Page{CoverURL: "https://stub.test/c.png", FaviconURL: "https://stub.test/f.png"}, nil
		},
	})

	before := env.list(t, "")
	if before.Total == 0 {
		t.Fatal("expected seeded bookmarks")
	}
	for _, b := range before.Bookmarks {
		if b.CoverURL != "" {
			t.Fatalf("seeded bookmark already has a cover: %+v", b)
		}
	}

	env.api.BackfillMedia(context.Background())
	after := env.list(t, "")
	for _, b := range after.Bookmarks {
		if b.CoverURL == "" || b.FaviconURL == "" {
			t.Fatalf("not backfilled: %s", b.Title)
		}
	}
	first := pageCalls.Load()
	if int(first) != before.Total {
		t.Fatalf("page fetches = %d, want %d", first, before.Total)
	}

	// A second pass must not hit the sites again.
	env.api.BackfillMedia(context.Background())
	if pageCalls.Load() != first {
		t.Fatalf("second backfill refetched pages: %d -> %d", first, pageCalls.Load())
	}
}

func TestBackfillStopsWhenContextIsCancelled(t *testing.T) {
	var calls atomic.Int32
	env, _ := newMediaEnv(t, api.Options{
		Fetch: func(context.Context, string) (meta.Page, error) {
			calls.Add(1)
			return meta.Page{}, nil
		},
	})
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	env.api.BackfillMedia(ctx)
	if calls.Load() != 0 {
		t.Fatalf("fetched %d pages after cancel", calls.Load())
	}
}

// iconPNG is a 128px icon, large enough to become a cover card.
var iconPNG = func() []byte {
	img := image.NewNRGBA(image.Rect(0, 0, 128, 128))
	for i := range img.Pix {
		img.Pix[i] = 0x80
	}
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		panic(err)
	}
	return buf.Bytes()
}()

func TestLargestIconBecomesCoverCardWhenPageHasNoCover(t *testing.T) {
	var fetched []string
	var mu sync.Mutex
	env, _ := newMediaEnv(t, api.Options{
		Fetch: func(context.Context, string) (meta.Page, error) {
			return meta.Page{Title: "No cover", IconURL: "https://stub.test/apple.png", FaviconURL: "https://stub.test/f.png"}, nil
		},
		FetchImage: func(_ context.Context, url string, _ int64) (meta.Image, error) {
			mu.Lock()
			fetched = append(fetched, url)
			mu.Unlock()
			if strings.HasSuffix(url, "apple.png") {
				return meta.Image{Data: iconPNG, MIME: "image/png"}, nil
			}
			return meta.Image{Data: tinyPNG, MIME: "image/png"}, nil
		},
	})
	bm := env.createCached(t, "https://nocover.example/", "No cover")

	response := env.request(t, http.MethodGet, bm.CoverURL, nil, false)
	body, _ := io.ReadAll(response.Body)
	response.Body.Close()
	cover, err := jpeg.Decode(bytes.NewReader(body))
	if err != nil {
		t.Fatalf("cover is not a JPEG card: %v", err)
	}
	if b := cover.Bounds(); b.Dx() != thumb.CardWidth || b.Dy() != thumb.CardHeight {
		t.Fatalf("cover size = %v", b)
	}
	mu.Lock()
	defer mu.Unlock()
	if !slices.Contains(fetched, "https://stub.test/apple.png") {
		t.Fatalf("icon was not downloaded: %v", fetched)
	}
}

func TestUndecodableCoverFallsBackToIcon(t *testing.T) {
	env, _ := newMediaEnv(t, api.Options{
		Fetch: func(context.Context, string) (meta.Page, error) {
			return meta.Page{CoverURL: "https://stub.test/broken.png", IconURL: "https://stub.test/icon.png"}, nil
		},
		FetchImage: func(_ context.Context, url string, _ int64) (meta.Image, error) {
			if strings.HasSuffix(url, "broken.png") {
				// Sniffs as PNG but cannot be decoded.
				return meta.Image{Data: append([]byte("\x89PNG\r\n\x1a\n"), make([]byte, 32)...), MIME: "image/png"}, nil
			}
			return meta.Image{Data: iconPNG, MIME: "image/png"}, nil
		},
	})
	created := env.createBookmark(t, "https://broken.example/", "Broken")
	waitFor(t, "cover from icon", func() bool {
		_, b := env.get(t, created.ID)
		return b.CoverURL != ""
	})
}

func TestTinyIconsLeaveNoCover(t *testing.T) {
	env, _ := newMediaEnv(t, api.Options{
		Fetch: func(context.Context, string) (meta.Page, error) {
			return meta.Page{IconURL: "https://stub.test/16.png", FaviconURL: "https://stub.test/16.png"}, nil
		},
		// Every URL, including the /apple-touch-icon.png and /favicon.ico guesses, is 2x2.
	})
	created := env.createBookmark(t, "https://tiny.example/", "Tiny")
	waitFor(t, "favicon", func() bool {
		_, b := env.get(t, created.ID)
		return b.FaviconURL != ""
	})
	if _, b := env.get(t, created.ID); b.CoverURL != "" {
		t.Fatalf("cover = %q, want none from a 2x2 icon", b.CoverURL)
	}
}
