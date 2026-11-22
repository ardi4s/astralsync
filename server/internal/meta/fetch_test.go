package meta

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func parseString(t *testing.T, doc, pageURL string) Page {
	t.Helper()
	u, err := url.Parse(pageURL)
	if err != nil {
		t.Fatal(err)
	}
	return parse(strings.NewReader(doc), u)
}

func TestOpenGraphBeatsTitleTag(t *testing.T) {
	page := parseString(t, `<!doctype html><html><head>
		<title>  Plain   Title </title>
		<meta property="og:title" content="OG Title">
		<meta property="og:description" content="OG description here">
		<meta property="og:image" content="/img/cover.png">
		<link rel="icon" href="/static/fav.png">
	</head><body></body></html>`, "https://example.com/post/1?x=1")

	if page.Title != "OG Title" {
		t.Errorf("title = %q", page.Title)
	}
	if page.Description != "OG description here" {
		t.Errorf("description = %q", page.Description)
	}
	if page.CoverURL != "https://example.com/img/cover.png" {
		t.Errorf("cover = %q", page.CoverURL)
	}
	if page.FaviconURL != "https://example.com/static/fav.png" {
		t.Errorf("favicon = %q", page.FaviconURL)
	}
}

func TestOpenGraphKeysInNameAttribute(t *testing.T) {
	// MDN ships <meta name="og:image">, not property=.
	page := parseString(t, `<head><title>Doc</title>
		<meta name="og:image" content="https://cdn.example.org/social.png">
		<meta name="og:title" content="Named OG">
	</head>`, "https://example.org/")
	if page.CoverURL != "https://cdn.example.org/social.png" {
		t.Errorf("cover = %q", page.CoverURL)
	}
	if page.Title != "Named OG" {
		t.Errorf("title = %q", page.Title)
	}
}

func TestEntitiesAreDecoded(t *testing.T) {
	page := parseString(t, `<head><title>Fish &amp; Chips</title>
		<meta name="description" content="Join the world&#39;s most &quot;used&quot; platform">
	</head>`, "https://example.com/")
	if page.Title != "Fish & Chips" {
		t.Errorf("title = %q", page.Title)
	}
	if page.Description != `Join the world's most "used" platform` {
		t.Errorf("description = %q", page.Description)
	}
}

func TestRelativeURLsResolveAgainstPagePathAndBaseTag(t *testing.T) {
	page := parseString(t, `<head><meta property="og:image" content="cover.png"></head>`,
		"https://example.com/docs/guide/page.html")
	if page.CoverURL != "https://example.com/docs/guide/cover.png" {
		t.Errorf("relative cover = %q", page.CoverURL)
	}

	page = parseString(t, `<head><base href="https://static.example.com/assets/">
		<meta property="og:image" content="hero.jpg"></head>`, "https://example.com/p")
	if page.CoverURL != "https://static.example.com/assets/hero.jpg" {
		t.Errorf("cover with <base> = %q", page.CoverURL)
	}

	page = parseString(t, `<head><meta property="og:image" content="//cdn.example.org/p.png"></head>`,
		"https://example.com/")
	if page.CoverURL != "https://cdn.example.org/p.png" {
		t.Errorf("protocol-relative cover = %q", page.CoverURL)
	}
}

func TestNonHTTPImageURLsAreRejected(t *testing.T) {
	page := parseString(t, `<head><meta property="og:image" content="javascript:alert(1)">
		<meta name="twitter:image" content="data:image/png;base64,AAAA"></head>`, "https://example.com/")
	if page.CoverURL != "" {
		t.Errorf("cover = %q, want empty", page.CoverURL)
	}
}

func TestCoverFallbackOrder(t *testing.T) {
	cases := []struct {
		name string
		head string
		want string
	}{
		{"og beats twitter even when twitter comes first",
			`<meta name="twitter:image" content="https://a.test/tw.png"><meta property="og:image" content="https://a.test/og.png">`,
			"https://a.test/og.png"},
		{"twitter when no og",
			`<meta name="twitter:image:src" content="https://a.test/tw.png">`, "https://a.test/tw.png"},
		{"json-ld string",
			`<script type="application/ld+json">{"@type":"Article","image":"https://a.test/ld.png"}</script>`,
			"https://a.test/ld.png"},
		{"json-ld list",
			`<script type="application/ld+json">{"image":["https://a.test/1.png","https://a.test/2.png"]}</script>`,
			"https://a.test/1.png"},
		{"json-ld ImageObject",
			`<script type="application/ld+json">{"image":{"@type":"ImageObject","url":"https://a.test/obj.png"}}</script>`,
			"https://a.test/obj.png"},
		{"json-ld @graph",
			`<script type="application/ld+json">{"@graph":[{"@type":"WebSite"},{"@type":"Article","image":{"url":"https://a.test/g.png","@type":"ImageObject"}}]}</script>`,
			"https://a.test/g.png"},
		{"json-ld garbage is ignored",
			`<script type="application/ld+json">{not json</script><link rel="image_src" href="https://a.test/src.png">`,
			"https://a.test/src.png"},
		{"link image_src",
			`<link rel="image_src" href="https://a.test/src.png">`, "https://a.test/src.png"},
		{"og beats json-ld",
			`<script type="application/ld+json">{"image":"https://a.test/ld.png"}</script><meta property="og:image" content="https://a.test/og.png">`,
			"https://a.test/og.png"},
	}
	for _, tc := range cases {
		page := parseString(t, "<html><head>"+tc.head+"</head><body></body></html>", "https://a.test/")
		if page.CoverURL != tc.want {
			t.Errorf("%s: cover = %q, want %q", tc.name, page.CoverURL, tc.want)
		}
	}
}

func TestBodyImageFallbackSkipsChrome(t *testing.T) {
	doc := `<html><head><title>No social tags</title></head><body>
		<img src="/logo.png" width="300">
		<img src="data:image/png;base64,AAAA" width="400">
		<img src="/vector.svg" width="400">
		<img src="/spinner.gif" width="400">
		<img src="/tiny.png" width="16" height="16">
		<img src="/a.png" class="user-avatar" width="300">
		<img data-src="/lazy-article.jpg" width="640">
		<img src="/second.jpg" width="640">
	</body></html>`
	page := parseString(t, doc, "https://blog.example.com/2024/post")
	if page.CoverURL != "https://blog.example.com/lazy-article.jpg" {
		t.Errorf("cover = %q", page.CoverURL)
	}
}

func TestBodyImageNeverFallsBackToIcons(t *testing.T) {
	page := parseString(t, `<head><link rel="apple-touch-icon" href="/apple.png"></head><body><p>text only</p></body>`,
		"https://plain.example.com/")
	if page.CoverURL != "" {
		t.Errorf("cover = %q, want empty (an icon is not a cover)", page.CoverURL)
	}
	if page.FaviconURL != "https://plain.example.com/apple.png" {
		t.Errorf("favicon = %q", page.FaviconURL)
	}
}

func TestIconPreference(t *testing.T) {
	page := parseString(t, `<head>
		<link rel="apple-touch-icon" href="/apple.png">
		<link rel="shortcut icon" href="/short.ico">
		<link rel="icon" href="/second.png"></head>`, "https://example.com/")
	if page.FaviconURL != "https://example.com/short.ico" {
		t.Errorf("favicon = %q, want first regular icon", page.FaviconURL)
	}
}

func TestTitleInsideBodyIsIgnored(t *testing.T) {
	page := parseString(t, `<head></head><body><svg><title>Icon label</title></svg></body>`, "https://example.com/")
	if page.Title != "" {
		t.Errorf("title = %q", page.Title)
	}
}

func TestMalformedMarkupDoesNotPanic(t *testing.T) {
	for _, doc := range []string{"", "<", "<meta", `<meta property="og:image" content="`, "<head><title>unclosed", "\x00\xff\xfe"} {
		_ = parseString(t, doc, "https://example.com/")
	}
}

func TestInterstitialTitles(t *testing.T) {
	for _, title := range []string{"Just a moment...", "Attention Required! | Cloudflare", "Access denied", "403 Forbidden"} {
		if !isInterstitial(title) {
			t.Errorf("%q should be treated as a bot-check page", title)
		}
	}
	for _, title := range []string{"", "Go by Example", "A moment in time", "How access control works"} {
		if isInterstitial(title) {
			t.Errorf("%q should not be treated as a bot-check page", title)
		}
	}
}

func serve(t *testing.T, handler http.HandlerFunc) *httptest.Server {
	t.Helper()
	srv := httptest.NewServer(handler)
	t.Cleanup(srv.Close)
	return srv
}

func fetch(t *testing.T, target string) (Page, error) {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	return Fetch(ctx, target)
}

func TestFetchReadsHTMLAndFallsBackToOriginFavicon(t *testing.T) {
	srv := serve(t, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		_, _ = w.Write([]byte(`<html><head><title>Hello</title>
			<meta property="og:image" content="c.png"></head><body>x</body></html>`))
	})

	page, err := fetch(t, srv.URL+"/dir/page")
	if err != nil {
		t.Fatal(err)
	}
	if page.Title != "Hello" || page.CoverURL != srv.URL+"/dir/c.png" || page.FaviconURL != srv.URL+"/favicon.ico" {
		t.Errorf("page = %+v", page)
	}
}

func TestFetchResolvesRelativeURLsAgainstFinalRedirectTarget(t *testing.T) {
	srv := serve(t, func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/short" {
			http.Redirect(w, r, "/articles/long-name", http.StatusFound)
			return
		}
		w.Header().Set("Content-Type", "text/html")
		_, _ = w.Write([]byte(`<head><meta property="og:image" content="cover.png"></head>`))
	})
	page, err := fetch(t, srv.URL+"/short")
	if err != nil {
		t.Fatal(err)
	}
	if page.CoverURL != srv.URL+"/articles/cover.png" {
		t.Errorf("cover = %q", page.CoverURL)
	}
}

func TestFetchSkipsNonHTML(t *testing.T) {
	srv := serve(t, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/pdf")
		_, _ = w.Write([]byte("%PDF-1.4"))
	})
	page, err := fetch(t, srv.URL)
	if err != nil {
		t.Fatal(err)
	}
	if page != (Page{}) {
		t.Errorf("page = %+v, want empty", page)
	}
}

func TestFetchRetriesBlockedRequestWithBrowserUserAgent(t *testing.T) {
	var calls atomic.Int32
	srv := serve(t, func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		if strings.Contains(r.UserAgent(), "AstralSync") {
			w.WriteHeader(http.StatusForbidden)
			return
		}
		w.Header().Set("Content-Type", "text/html")
		_, _ = w.Write([]byte(`<head><title>Welcome</title></head>`))
	})
	page, err := fetch(t, srv.URL)
	if err != nil {
		t.Fatalf("err = %v", err)
	}
	if page.Title != "Welcome" || calls.Load() != 2 {
		t.Errorf("title=%q calls=%d", page.Title, calls.Load())
	}
}

func TestFetchDiscardsBotCheckPage(t *testing.T) {
	srv := serve(t, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html")
		_, _ = w.Write([]byte(`<head><title>Just a moment...</title>
			<meta property="og:image" content="/challenge.png"></head>`))
	})
	page, err := fetch(t, srv.URL)
	if !errors.Is(err, ErrBlocked) {
		t.Fatalf("err = %v, want ErrBlocked", err)
	}
	if page.Title != "" || page.CoverURL != "" || page.Description != "" {
		t.Errorf("challenge content leaked into result: %+v", page)
	}
	if page.FaviconURL != srv.URL+"/favicon.ico" {
		t.Errorf("favicon = %q, want origin guess", page.FaviconURL)
	}
}

func TestFetchReportsHTTPErrors(t *testing.T) {
	srv := serve(t, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html")
		w.WriteHeader(http.StatusNotFound)
		_, _ = w.Write([]byte(`<head><title>Not found</title></head>`))
	})
	page, err := fetch(t, srv.URL)
	if err == nil || errors.Is(err, ErrBlocked) {
		t.Fatalf("err = %v, want a plain status error", err)
	}
	if page.Title != "" {
		t.Errorf("error page title leaked: %q", page.Title)
	}
}

func TestFetchReturnsErrorWhenUnreachable(t *testing.T) {
	srv := httptest.NewServer(http.NotFoundHandler())
	target := srv.URL
	srv.Close()
	if _, err := fetch(t, target); err == nil {
		t.Fatal("expected an error for a closed server")
	}
}

func TestCleanTrimsAndCapsOnRuneBoundary(t *testing.T) {
	if got := clean("  a \n\t b  "); got != "a b" {
		t.Errorf("clean = %q", got)
	}
	got := clean(strings.Repeat("é", 2000))
	if len(got) > 1024 {
		t.Errorf("len = %d, want <= 1024", len(got))
	}
	if strings.ContainsRune(got, '\ufffd') {
		t.Error("clean cut a multibyte rune in half")
	}
}

func TestFaviconPrefersLargestDeclaredSize(t *testing.T) {
	page := parseString(t, `<head>
		<link rel="icon" href="/16.png" sizes="16x16">
		<link rel="icon" href="/icon-192x192.png">
		<link rel="icon" href="/32.png" sizes="32x32">
		<link rel="apple-touch-icon" href="/apple.png"></head>`, "https://example.com/")
	if page.FaviconURL != "https://example.com/icon-192x192.png" {
		t.Errorf("favicon = %q, want size from the file name", page.FaviconURL)
	}
}

func TestCoverIconIsLargestRasterIcon(t *testing.T) {
	page := parseString(t, `<head>
		<link rel="icon" href="/logo.svg" type="image/svg+xml" sizes="any">
		<link rel="icon" href="/32.png" sizes="32x32">
		<link rel="apple-touch-icon" href="/apple.png">
		<meta name="msapplication-TileImage" content="/tile-310x310.png"></head>`, "https://example.com/")
	if page.IconURL != "https://example.com/tile-310x310.png" {
		t.Errorf("icon = %q, want the 310px tile", page.IconURL)
	}
	if page.FaviconURL != "https://example.com/logo.svg" {
		t.Errorf("favicon = %q, want the scalable icon", page.FaviconURL)
	}
	if page.CoverURL != "" {
		t.Errorf("cover = %q, icons must not become the cover URL", page.CoverURL)
	}
}

func TestCoverIconSkipsDeclaredTinyIcons(t *testing.T) {
	page := parseString(t, `<head><link rel="icon" href="/32.png" sizes="32x32"><link rel="icon" href="/16.png" sizes="16x16"></head>`,
		"https://example.com/")
	if page.IconURL != "" {
		t.Errorf("icon = %q, want none for declared tiny icons", page.IconURL)
	}
}

func TestCoverIconFallsBackToUndeclaredSize(t *testing.T) {
	// reactrouter.com: two PNG icons without sizes. The real size is checked later.
	page := parseString(t, `<head>
		<link rel="icon" href="/32.png" sizes="32x32">
		<link rel="icon" href="/favicon-light.png" type="image/png" media="(prefers-color-scheme: light)">
		<link rel="icon" href="/favicon-dark.png" type="image/png" media="(prefers-color-scheme: dark)"></head>`,
		"https://example.com/")
	if page.IconURL != "https://example.com/favicon-light.png" {
		t.Errorf("icon = %q", page.IconURL)
	}
}
