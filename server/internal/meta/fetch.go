// Package meta fetches a page's title, description, favicon and cover image.
//
// Cover images are looked up in this order: og:image, twitter:image, JSON-LD
// "image", <link rel="image_src">, then the first content-sized <img> in the
// body. Icons are ranked by declared size: the favicon is the largest regular
// icon, and IconURL (the cover fallback, as in Shiori) is the largest raster
// icon of at least 96px, apple-touch and Windows tile images included.
// A partial result is normal; callers keep whatever was found.
package meta

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"golang.org/x/net/html"
)

// Page holds the metadata extracted from a web page.
type Page struct {
	Title       string
	Description string
	FaviconURL  string
	CoverURL    string
	// IconURL is the largest raster site icon, used as a cover card when the
	// page has no cover image (as Shiori does). Empty if no icon is big enough.
	IconURL string
}

// ErrBlocked means the site answered with an error status or a bot-check page.
// The returned Page may still carry a favicon guess.
var ErrBlocked = errors.New("page blocked automated fetch")

const (
	botUserAgent     = "Mozilla/5.0 (compatible; AstralSync/1.0; +https://github.com/astralsync/astralsync)"
	browserUserAgent = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"

	maxBodyBytes  = 512 * 1024
	maxImagesSeen = 40
)

var defaultClient = &http.Client{
	Timeout: 10 * time.Second,
	CheckRedirect: func(req *http.Request, via []*http.Request) error {
		if len(via) >= 5 {
			return http.ErrUseLastResponse
		}
		return nil
	},
}

// Fetch downloads rawURL and extracts metadata. If the first attempt is
// blocked, it retries once with a regular browser User-Agent.
func Fetch(ctx context.Context, rawURL string) (Page, error) {
	page, err := fetchOnce(ctx, rawURL, botUserAgent)
	if errors.Is(err, ErrBlocked) {
		retry, retryErr := fetchOnce(ctx, rawURL, browserUserAgent)
		if retryErr == nil {
			return retry, nil
		}
		if retry != (Page{}) {
			page = retry
		}
		return page, retryErr
	}
	return page, err
}

func fetchOnce(ctx context.Context, rawURL, userAgent string) (Page, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return Page{}, err
	}
	req.Header.Set("User-Agent", userAgent)
	req.Header.Set("Accept", "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8")
	req.Header.Set("Accept-Language", "en")

	resp, err := defaultClient.Do(req)
	if err != nil {
		return Page{}, err
	}
	defer resp.Body.Close()

	// Relative URLs resolve against where we ended up, not where we started.
	final := resp.Request.URL

	if resp.StatusCode >= 400 {
		page := Page{FaviconURL: faviconFromOrigin(final)}
		switch resp.StatusCode {
		case http.StatusUnauthorized, http.StatusForbidden, http.StatusTooManyRequests, http.StatusServiceUnavailable:
			return page, ErrBlocked
		}
		return page, fmt.Errorf("unexpected status %d", resp.StatusCode)
	}

	ct := strings.ToLower(resp.Header.Get("Content-Type"))
	if !strings.Contains(ct, "html") {
		return Page{}, nil
	}

	page := parse(io.LimitReader(resp.Body, maxBodyBytes), final)
	if isInterstitial(page.Title) {
		return Page{FaviconURL: faviconFromOrigin(final)}, ErrBlocked
	}
	if page.FaviconURL == "" {
		page.FaviconURL = faviconFromOrigin(final)
	}
	return page, nil
}

// interstitialTitles are titles of bot-check and error pages. Saving one as a
// bookmark title would be worse than saving nothing.
var interstitialTitles = []string{
	"just a moment",
	"attention required",
	"access denied",
	"checking your browser",
	"verify you are human",
	"are you a robot",
	"security check",
	"ddos protection",
	"403 forbidden",
	"error 1020",
}

func isInterstitial(title string) bool {
	lower := strings.ToLower(strings.TrimSpace(title))
	if lower == "" {
		return false
	}
	for _, marker := range interstitialTitles {
		if strings.HasPrefix(lower, marker) {
			return true
		}
	}
	return false
}

// parse reads HTML and returns the best metadata it finds. It never fails:
// malformed markup yields whatever was seen before the problem.
func parse(r io.Reader, pageURL *url.URL) Page {
	var (
		ogTitle, twTitle, docTitle string
		ogDesc, twDesc, metaDesc   string
		ogImage, twImage           string
		ldImage, linkImage         string
		bodyImage                  string
		icons                      []icon

		base       = pageURL
		inHead     = true
		inTitle    = false
		inLD       = false
		imagesSeen = 0
	)

	z := html.NewTokenizer(r)
	for {
		switch z.Next() {
		case html.ErrorToken:
			goto done

		case html.TextToken:
			text := string(z.Text())
			switch {
			case inTitle && docTitle == "":
				docTitle = clean(text)
			case inLD && ldImage == "":
				ldImage = resolve(jsonLDImage(text), base)
			}

		case html.EndTagToken:
			name, _ := z.TagName()
			switch string(name) {
			case "title":
				inTitle = false
			case "script":
				inLD = false
			}

		case html.StartTagToken, html.SelfClosingTagToken:
			nameBytes, hasAttr := z.TagName()
			name := string(nameBytes)
			attrs := map[string]string{}
			for hasAttr {
				var key, val []byte
				key, val, hasAttr = z.TagAttr()
				attrs[strings.ToLower(string(key))] = string(val)
			}

			switch name {
			case "base":
				if href := strings.TrimSpace(attrs["href"]); href != "" {
					if resolved, err := pageURL.Parse(href); err == nil {
						base = resolved
					}
				}
			case "title":
				if inHead {
					inTitle = true
				}
			case "body":
				inHead = false
			case "script":
				inLD = strings.EqualFold(strings.TrimSpace(attrs["type"]), "application/ld+json")
			case "meta":
				// Sites use both property= and name= for Open Graph keys.
				key := strings.ToLower(strings.TrimSpace(attrs["property"]))
				if key == "" {
					key = strings.ToLower(strings.TrimSpace(attrs["name"]))
				}
				content := strings.TrimSpace(attrs["content"])
				if key == "" || content == "" {
					break
				}
				switch key {
				case "og:title":
					ogTitle = firstNonEmpty(ogTitle, clean(content))
				case "twitter:title":
					twTitle = firstNonEmpty(twTitle, clean(content))
				case "og:description":
					ogDesc = firstNonEmpty(ogDesc, clean(content))
				case "twitter:description":
					twDesc = firstNonEmpty(twDesc, clean(content))
				case "description":
					metaDesc = firstNonEmpty(metaDesc, clean(content))
				case "og:image", "og:image:url", "og:image:secure_url":
					ogImage = firstNonEmpty(ogImage, resolve(content, base))
				case "twitter:image", "twitter:image:src":
					twImage = firstNonEmpty(twImage, resolve(content, base))
				case "msapplication-tileimage":
					if u := resolve(content, base); u != "" {
						// Windows tiles are 144px unless the file name says otherwise.
						tile := newIcon(u, "", "", false)
						tile.tile = true
						if tile.size == 0 {
							tile.size = 144
						}
						icons = append(icons, tile)
					}
				}
			case "link":
				href := strings.TrimSpace(attrs["href"])
				if href == "" {
					break
				}
				rels := strings.Fields(strings.ToLower(attrs["rel"]))
				switch {
				case hasToken(rels, "image_src"):
					linkImage = firstNonEmpty(linkImage, resolve(href, base))
				case hasToken(rels, "apple-touch-icon"), hasToken(rels, "apple-touch-icon-precomposed"):
					if u := resolve(href, base); u != "" {
						icons = append(icons, newIcon(u, attrs["type"], attrs["sizes"], true))
					}
				case hasToken(rels, "icon"):
					if u := resolve(href, base); u != "" {
						icons = append(icons, newIcon(u, attrs["type"], attrs["sizes"], false))
					}
				}
			case "img":
				if bodyImage != "" || imagesSeen >= maxImagesSeen {
					break
				}
				imagesSeen++
				if src := contentImage(attrs); src != "" {
					bodyImage = resolve(src, base)
				}
			}
		}
	}
done:
	return Page{
		Title:       firstNonEmpty(ogTitle, twTitle, docTitle),
		Description: firstNonEmpty(ogDesc, twDesc, metaDesc),
		CoverURL:    firstNonEmpty(ogImage, twImage, ldImage, linkImage, bodyImage),
		FaviconURL:  pickFavicon(icons),
		IconURL:     pickCoverIcon(icons),
	}
}

// icon is one <link rel="icon">-like declaration.
type icon struct {
	url    string
	size   int // longest declared edge in px; 0 if unknown
	vector bool
	apple  bool
	tile   bool
}

var sizePattern = regexp.MustCompile(`(?i)(\d+)x(\d+)`)

// minCoverIcon is the smallest icon worth turning into a cover card.
const minCoverIcon = 96

// appleTouchDefault is the size iOS expects when apple-touch-icon has no sizes.
const appleTouchDefault = 180

func newIcon(rawURL, typ, sizes string, apple bool) icon {
	ic := icon{url: rawURL, apple: apple}
	path := strings.ToLower(rawURL)
	if i := strings.IndexAny(path, "?#"); i >= 0 {
		path = path[:i]
	}
	ic.vector = strings.Contains(strings.ToLower(typ), "svg") || strings.HasSuffix(path, ".svg")
	// Size from sizes="", then from the file name (icon-192x192.png).
	for _, field := range append(strings.Fields(sizes), path) {
		if strings.EqualFold(field, "any") {
			ic.size = max(ic.size, 512)
			continue
		}
		for _, m := range sizePattern.FindAllStringSubmatch(field, -1) {
			w, _ := strconv.Atoi(m[1])
			h, _ := strconv.Atoi(m[2])
			ic.size = max(ic.size, max(w, h))
		}
	}
	if apple && ic.size == 0 {
		ic.size = appleTouchDefault
	}
	return ic
}

// pickFavicon prefers regular icons and, among them, the largest declared
// size; declaration order breaks ties, so a page without sizes keeps its first
// icon. An apple-touch icon is the fallback.
func pickFavicon(icons []icon) string {
	best := -1
	for i, ic := range icons {
		if ic.apple || ic.tile {
			continue
		}
		if best < 0 || ic.size > icons[best].size {
			best = i
		}
	}
	if best >= 0 {
		return icons[best].url
	}
	for _, ic := range icons {
		if ic.apple {
			return ic.url
		}
	}
	return ""
}

// pickCoverIcon returns the best raster icon for a cover card: the largest
// declared one of at least minCoverIcon px, otherwise the first raster icon
// with no declared size (its real size is checked after download). Vector
// icons are skipped because the cover pipeline cannot rasterise them.
func pickCoverIcon(icons []icon) string {
	best, unknown := -1, -1
	for i, ic := range icons {
		if ic.vector {
			continue
		}
		if ic.size == 0 {
			if unknown < 0 {
				unknown = i
			}
			continue
		}
		if ic.size >= minCoverIcon && (best < 0 || ic.size > icons[best].size) {
			best = i
		}
	}
	switch {
	case best >= 0:
		return icons[best].url
	case unknown >= 0:
		return icons[unknown].url
	}
	return ""
}

// contentImage returns an <img> source only if it looks like article content
// rather than chrome: no tiny, vector, inline, or logo/icon/avatar images.
func contentImage(attrs map[string]string) string {
	src := ""
	for _, key := range []string{"src", "data-src", "data-original", "data-lazy-src"} {
		if v := strings.TrimSpace(attrs[key]); v != "" {
			src = v
			break
		}
	}
	if src == "" || strings.HasPrefix(strings.ToLower(src), "data:") {
		return ""
	}

	path := strings.ToLower(src)
	if i := strings.IndexAny(path, "?#"); i >= 0 {
		path = path[:i]
	}
	for _, ext := range []string{".svg", ".gif", ".ico"} {
		if strings.HasSuffix(path, ext) {
			return ""
		}
	}

	for _, dim := range []string{"width", "height"} {
		if raw := strings.TrimSuffix(strings.TrimSpace(attrs[dim]), "px"); raw != "" {
			if n, err := strconv.Atoi(raw); err == nil && n < 120 {
				return ""
			}
		}
	}

	hint := strings.ToLower(src + " " + attrs["class"] + " " + attrs["id"] + " " + attrs["alt"])
	for _, word := range []string{"logo", "icon", "avatar", "gravatar", "sprite", "pixel", "spacer", "tracking", "emoji", "badge"} {
		if strings.Contains(hint, word) {
			return ""
		}
	}
	return src
}

// jsonLDImage pulls an image URL out of a JSON-LD block. It understands the
// shapes sites use: a string, a list, an ImageObject, or a @graph of nodes.
func jsonLDImage(raw string) string {
	var doc any
	if err := json.Unmarshal([]byte(strings.TrimSpace(raw)), &doc); err != nil {
		return ""
	}
	return imageFromJSON(doc, 0)
}

func imageFromJSON(v any, depth int) string {
	if depth > 6 {
		return ""
	}
	switch node := v.(type) {
	case string:
		return strings.TrimSpace(node)
	case []any:
		for _, item := range node {
			if found := imageFromJSON(item, depth+1); found != "" {
				return found
			}
		}
	case map[string]any:
		if img, ok := node["image"]; ok {
			if found := imageFromJSON(img, depth+1); found != "" {
				return found
			}
		}
		if u, ok := node["url"].(string); ok && strings.EqualFold(fmt.Sprint(node["@type"]), "ImageObject") {
			return strings.TrimSpace(u)
		}
		if graph, ok := node["@graph"]; ok {
			return imageFromJSON(graph, depth+1)
		}
	}
	return ""
}

// resolve turns href into an absolute http(s) URL, or "" if it cannot be one.
func resolve(href string, base *url.URL) string {
	href = strings.TrimSpace(href)
	if href == "" || base == nil {
		return ""
	}
	ref, err := url.Parse(href)
	if err != nil {
		return ""
	}
	abs := base.ResolveReference(ref)
	if abs.Scheme != "http" && abs.Scheme != "https" {
		return ""
	}
	return abs.String()
}

func faviconFromOrigin(u *url.URL) string {
	if u == nil || u.Host == "" {
		return ""
	}
	return (&url.URL{Scheme: u.Scheme, Host: u.Host, Path: "/favicon.ico"}).String()
}

func hasToken(tokens []string, want string) bool {
	for _, t := range tokens {
		if t == want {
			return true
		}
	}
	return false
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if v != "" {
			return v
		}
	}
	return ""
}

// clean collapses whitespace, drops invalid UTF-8, and caps length on a rune
// boundary.
func clean(s string) string {
	s = strings.Join(strings.Fields(s), " ")
	if !utf8.ValidString(s) {
		s = strings.ToValidUTF8(s, "")
	}
	if len(s) > 1024 {
		cut := 1024
		for cut > 0 && !utf8.RuneStart(s[cut]) {
			cut--
		}
		s = s[:cut]
	}
	return s
}
