package webui

import (
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"
)

type Handler struct {
	dist  string
	index string
}

func New(dist string) http.Handler {
	return &Handler{
		dist:  dist,
		index: filepath.Join(dist, "index.html"),
	}
}

func (h *Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		http.NotFound(w, r)
		return
	}

	clean := path.Clean("/" + r.URL.Path)
	relative := strings.TrimPrefix(clean, "/")
	if relative == "" || strings.HasSuffix(relative, "/") {
		relative = path.Join(relative, "index.html")
	}
	if strings.HasPrefix(relative, "..") {
		http.NotFound(w, r)
		return
	}

	target := filepath.Join(h.dist, filepath.FromSlash(relative))
	info, err := os.Stat(target)
	if err == nil && !info.IsDir() {
		h.serveFile(w, r, target, clean)
		return
	}

	if strings.HasPrefix(clean, "/assets/") || path.Ext(clean) != "" {
		http.NotFound(w, r)
		return
	}
	if _, err := os.Stat(h.index); err != nil {
		http.Error(w, "AstralSync web build not found. Run the web build first.", http.StatusServiceUnavailable)
		return
	}
	h.serveFile(w, r, h.index, clean)
}

func (h *Handler) serveFile(w http.ResponseWriter, r *http.Request, target, urlPath string) {
	switch {
	case strings.HasPrefix(urlPath, "/assets/"):
		w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	// SPA routes such as /bookmarks are served index.html too; a cached copy
	// would pin the old hashed bundle after a deploy.
	case target == h.index || urlPath == "/" || strings.HasSuffix(urlPath, ".html"):
		w.Header().Set("Cache-Control", "no-cache")
	case strings.HasSuffix(urlPath, "sw.js") || strings.HasSuffix(urlPath, "manifest.webmanifest"):
		w.Header().Set("Cache-Control", "no-cache")
	default:
		w.Header().Set("Cache-Control", "public, max-age=3600")
	}
	http.ServeFile(w, r, target)
}
