package api

import (
	"context"
	"log/slog"
	"net/http"
	"strings"

	"github.com/astralsync/astralsync/server/internal/auth"
)

// reqInfo collects what handlers learn about one request so the single access
// log line can say who called, why a request failed and what it did. It holds
// ids, counts and error codes only: never URLs, titles, tokens or bodies.
type reqInfo struct {
	actor   string // "device", "session" or "" (anonymous)
	device  string // device id
	name    string // device name, as the owner typed it
	authErr string // why authentication failed
	errCode string // API error code written to the client
	errMsg  string // API error message written to the client
	attrs   []any  // extra key/value pairs from the handler
}

type reqInfoKey struct{}

func withReqInfo(r *http.Request) (*http.Request, *reqInfo) {
	info := &reqInfo{}
	return r.WithContext(context.WithValue(r.Context(), reqInfoKey{}, info)), info
}

func infoFrom(r *http.Request) *reqInfo {
	info, _ := r.Context().Value(reqInfoKey{}).(*reqInfo)
	return info
}

// logAttrs adds key/value pairs to the request's log line. Safe without a
// middleware (tests that call handlers directly).
func logAttrs(r *http.Request, kv ...any) {
	if info := infoFrom(r); info != nil {
		info.attrs = append(info.attrs, kv...)
	}
}

func (i *reqInfo) setPrincipal(p auth.Principal) {
	switch {
	case p.Device != nil:
		i.actor, i.device, i.name = "device", p.Device.ID, p.Device.Name
	case p.Session != nil:
		i.actor = "session"
	}
}

// authFailure names why a request was not authenticated, without echoing the
// credential.
func authFailure(r *http.Request) string {
	if strings.HasPrefix(r.Header.Get("Authorization"), "Bearer ") {
		return "device key unknown or revoked"
	}
	if cookie, err := r.Cookie(auth.CookieName); err == nil && cookie.Value != "" {
		return "session cookie expired or unknown"
	}
	return "no credentials sent"
}

// statusWriter records the status and size of a response.
type statusWriter struct {
	http.ResponseWriter
	status int
	bytes  int
}

func (w *statusWriter) WriteHeader(status int) {
	if w.status == 0 {
		w.status = status
	}
	w.ResponseWriter.WriteHeader(status)
}

func (w *statusWriter) Write(b []byte) (int, error) {
	if w.status == 0 {
		w.status = http.StatusOK
	}
	n, err := w.ResponseWriter.Write(b)
	w.bytes += n
	return n, err
}

func (w *statusWriter) Flush() {
	if f, ok := w.ResponseWriter.(http.Flusher); ok {
		f.Flush()
	}
}

// Unwrap lets http.ResponseController reach the underlying writer.
func (w *statusWriter) Unwrap() http.ResponseWriter { return w.ResponseWriter }

// quietPath reports requests that would drown the log at info level: the
// built web app's files and health probes.
func quietPath(path string) bool {
	return path == "/healthz" || path == "/readyz" ||
		strings.HasPrefix(path, "/assets/") || strings.HasPrefix(path, "/icons/") ||
		strings.HasPrefix(path, "/fonts/") || path == "/sw.js" ||
		path == "/manifest.webmanifest" || path == "/favicon.ico"
}

func requestLevel(status int, path string) slog.Level {
	switch {
	case status >= 500:
		return slog.LevelError
	case status >= 400 && !(status == http.StatusNotFound && quietPath(path)):
		return slog.LevelWarn
	case quietPath(path):
		return slog.LevelDebug
	}
	return slog.LevelInfo
}
