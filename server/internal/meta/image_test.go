package meta

import (
	"bytes"
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

// 1x1 PNG.
var tinyPNG = []byte{
	0x89, 'P', 'N', 'G', 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 'I', 'H', 'D', 'R', 0, 0, 0, 1, 0, 0, 0, 1,
	8, 6, 0, 0, 0, 0x1f, 0x15, 0xc4, 0x89, 0, 0, 0, 0x0d, 'I', 'D', 'A', 'T', 0x78, 0x9c, 0x63, 0xf8, 0xff,
	0xff, 0x3f, 0, 0x05, 0xfe, 0x02, 0xfe, 0xa7, 0x35, 0x81, 0x84, 0, 0, 0, 0, 'I', 'E', 'N', 'D', 0xae, 0x42, 0x60, 0x82,
}

func imageServer(t *testing.T, contentType string, status int, body []byte) *httptest.Server {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if contentType != "" {
			w.Header().Set("Content-Type", contentType)
		}
		w.WriteHeader(status)
		_, _ = w.Write(body)
	}))
	t.Cleanup(srv.Close)
	return srv
}

func fetchImage(t *testing.T, url string, max int64) (Image, error) {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	return FetchImage(ctx, url, max)
}

func TestFetchImageAcceptsRealPNGRegardlessOfDeclaredType(t *testing.T) {
	for _, declared := range []string{"image/png", "application/octet-stream", ""} {
		srv := imageServer(t, declared, 200, tinyPNG)
		img, err := fetchImage(t, srv.URL, 1<<20)
		if err != nil {
			t.Fatalf("declared %q: %v", declared, err)
		}
		if img.MIME != "image/png" || !bytes.Equal(img.Data, tinyPNG) {
			t.Fatalf("declared %q: got mime %q", declared, img.MIME)
		}
	}
}

func TestFetchImageRejectsHTMLAndScriptPretendingToBeImages(t *testing.T) {
	bodies := map[string][]byte{
		"html":       []byte("<!doctype html><html><script>alert(1)</script></html>"),
		"js":         []byte("alert(document.cookie)"),
		"empty":      {},
		"svg-as-png": []byte(`<svg xmlns="http://www.w3.org/2000/svg"></svg>`),
	}
	for name, body := range bodies {
		srv := imageServer(t, "image/png", 200, body)
		if _, err := fetchImage(t, srv.URL, 1<<20); !errors.Is(err, ErrNotImage) {
			t.Errorf("%s: err = %v, want ErrNotImage", name, err)
		}
	}
}

func TestFetchImageSVGNeedsDeclarationAndSVGContent(t *testing.T) {
	svg := []byte(`<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"></svg>`)
	img, err := fetchImage(t, imageServer(t, "image/svg+xml", 200, svg).URL, 1<<20)
	if err != nil || img.MIME != "image/svg+xml" {
		t.Fatalf("svg: img=%q err=%v", img.MIME, err)
	}

	html := []byte(`<html><body><svg></svg></body></html>`)
	if _, err := fetchImage(t, imageServer(t, "image/svg+xml", 200, html).URL, 1<<20); !errors.Is(err, ErrNotImage) {
		t.Fatalf("html declared as svg: err = %v", err)
	}
}

func TestFetchImageEnforcesSizeLimit(t *testing.T) {
	big := append(append([]byte{}, tinyPNG...), bytes.Repeat([]byte{0}, 5000)...)
	if _, err := fetchImage(t, imageServer(t, "image/png", 200, big).URL, 1000); !errors.Is(err, ErrTooLarge) {
		t.Fatalf("err = %v, want ErrTooLarge", err)
	}
	// Exactly at the limit is fine.
	if _, err := fetchImage(t, imageServer(t, "image/png", 200, tinyPNG).URL, int64(len(tinyPNG))); err != nil {
		t.Fatalf("at-limit image rejected: %v", err)
	}
}

func TestFetchImageRejectsErrorStatus(t *testing.T) {
	if _, err := fetchImage(t, imageServer(t, "image/png", 404, tinyPNG).URL, 1<<20); err == nil {
		t.Fatal("404 with an image body was accepted")
	}
}

func TestSniffAVIF(t *testing.T) {
	avif := append([]byte{0, 0, 0, 0x1c}, []byte("ftypavif")...)
	avif = append(avif, make([]byte, 16)...)
	if got := sniffImage(avif, ""); got != "image/avif" {
		t.Fatalf("avif sniffed as %q", got)
	}
	mp4 := append([]byte{0, 0, 0, 0x1c}, []byte("ftypisom")...)
	mp4 = append(mp4, make([]byte, 16)...)
	if got := sniffImage(mp4, "image/png"); got != "" {
		t.Fatalf("mp4 sniffed as %q", got)
	}
}
