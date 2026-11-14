package api

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/astralsync/astralsync/server/internal/auth"
	"github.com/astralsync/astralsync/server/internal/config"
	"github.com/astralsync/astralsync/server/internal/model"
	"github.com/astralsync/astralsync/server/internal/store"
)

type Server struct {
	cfg    config.Config
	store  *store.Store
	auth   *auth.Manager
	logger *slog.Logger
	web    http.Handler
}

func New(cfg config.Config, st *store.Store, manager *auth.Manager, logger *slog.Logger, web http.Handler) http.Handler {
	if logger == nil {
		logger = slog.Default()
	}
	server := &Server{cfg: cfg, store: st, auth: manager, logger: logger, web: web}

	root := http.NewServeMux()
	root.HandleFunc("GET /healthz", server.health)
	root.HandleFunc("GET /readyz", server.ready)
	server.register(root, "/api")
	server.register(root, "/v1")
	root.HandleFunc("/api/", server.notFound)
	root.HandleFunc("/v1/", server.notFound)
	if web != nil {
		root.Handle("/", web)
	} else {
		root.HandleFunc("/", server.notFound)
	}
	return server.middleware(root)
}

func (s *Server) register(mux *http.ServeMux, prefix string) {
	mux.HandleFunc("POST "+prefix+"/auth/login", s.login)
	mux.HandleFunc("POST "+prefix+"/auth/logout", s.logout)
	mux.HandleFunc("GET "+prefix+"/auth/me", s.me)

	mux.HandleFunc("GET "+prefix+"/overview", s.overview)
	mux.HandleFunc("GET "+prefix+"/bookmarks", s.listBookmarks)
	mux.HandleFunc("POST "+prefix+"/bookmarks", s.createBookmark)
	mux.HandleFunc("GET "+prefix+"/folders", s.listFolders)
	mux.HandleFunc("GET "+prefix+"/history", s.listHistory)
	mux.HandleFunc("POST "+prefix+"/history/{id}/promote", s.promoteHistory)
	mux.HandleFunc("GET "+prefix+"/tabs", s.listTabs)
	mux.HandleFunc("POST "+prefix+"/tabs/{id}/promote", s.promoteTab)

	mux.HandleFunc("GET "+prefix+"/devices", s.listDevices)
	mux.HandleFunc("POST "+prefix+"/devices/pairing-code", s.createPairingCode)
	mux.HandleFunc("POST "+prefix+"/devices/pair", s.pairDevice)
	mux.HandleFunc("DELETE "+prefix+"/devices/{id}", s.revokeDevice)

	mux.HandleFunc("GET "+prefix+"/sync/snapshot", s.syncSnapshot)
	mux.HandleFunc("POST "+prefix+"/sync/history", s.syncHistory)
	mux.HandleFunc("POST "+prefix+"/sync/tabs", s.syncTabs)
}

type meResponse struct {
	Owner     model.Owner `json:"owner"`
	CSRFToken string      `json:"csrfToken"`
	Demo      bool        `json:"demo"`
}

type bookmarkListResponse struct {
	Bookmarks []model.Bookmark `json:"bookmarks"`
	Folders   []model.Folder   `json:"folders"`
	Total     int              `json:"total"`
}

type historyResponse struct {
	Events []model.HistoryEvent `json:"events"`
}

type tabsResponse struct {
	Tabs []model.ActiveTab `json:"tabs"`
}

type devicesResponse struct {
	Devices []model.Device `json:"devices"`
}

type bookmarkInput struct {
	URL      string `json:"url"`
	Title    string `json:"title"`
	FolderID string `json:"folderId"`
}

type bookmarkResponse struct {
	Bookmark model.Bookmark `json:"bookmark"`
	Created  bool           `json:"created"`
}

type pairInput struct {
	Code     string `json:"code"`
	Name     string `json:"name"`
	Browser  string `json:"browser"`
	Platform string `json:"platform"`
}

type pairingCodeResponse struct {
	Code      string `json:"code"`
	ExpiresAt string `json:"expiresAt"`
}

type historyBatchInput struct {
	Events []struct {
		URL       string `json:"url"`
		Title     string `json:"title"`
		VisitedAt string `json:"visitedAt"`
	} `json:"events"`
}

type tabsSnapshotInput struct {
	Complete *bool `json:"complete"`
	Tabs     []struct {
		URL    string `json:"url"`
		Title  string `json:"title"`
		Active bool   `json:"active"`
	} `json:"tabs"`
}

type errorBody struct {
	Code      string `json:"code"`
	Message   string `json:"message"`
	RequestID string `json:"requestId,omitempty"`
}

type errorEnvelope struct {
	Error errorBody `json:"error"`
}

func (s *Server) health(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"status": "ok",
		"time":   model.Now(),
	})
}

func (s *Server) ready(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
	defer cancel()
	if err := s.store.Ping(ctx); err != nil {
		writeError(w, r, http.StatusServiceUnavailable, "unavailable", "database is not ready")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ready"})
}

func (s *Server) login(w http.ResponseWriter, r *http.Request) {
	var input struct {
		Token string `json:"token"`
	}
	if !decodeJSON(w, r, &input) {
		return
	}
	if strings.TrimSpace(input.Token) == "" {
		writeError(w, r, http.StatusBadRequest, "validation_error", "token is required")
		return
	}

	session, raw, err := s.auth.Login(r.Context(), input.Token)
	if err != nil {
		if errors.Is(err, auth.ErrUnauthorized) {
			writeError(w, r, http.StatusUnauthorized, "unauthorized", "That token did not match.")
			return
		}
		s.internalError(w, r, err)
		return
	}
	s.auth.SetCookie(w, raw)
	writeJSON(w, http.StatusOK, meResponse{
		Owner:     session.Owner,
		CSRFToken: session.CSRFToken,
		Demo:      false,
	})
}

func (s *Server) logout(w http.ResponseWriter, r *http.Request) {
	if cookie, err := r.Cookie(auth.CookieName); err == nil && cookie.Value != "" {
		_ = s.store.DeleteSessionByHash(r.Context(), auth.HashToken(cookie.Value))
	}
	s.auth.ClearCookie(w)
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) me(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.requireWeb(w, r)
	if !ok {
		return
	}
	writeJSON(w, http.StatusOK, meResponse{
		Owner:     principal.Owner,
		CSRFToken: principal.Session.CSRFToken,
		Demo:      false,
	})
}

func (s *Server) overview(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok {
		return
	}
	overview, err := s.store.Overview(r.Context(), principal.Owner.ID)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, overview)
}

func (s *Server) listBookmarks(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok {
		return
	}

	bookmarks, err := s.store.ListBookmarks(
		r.Context(),
		principal.Owner.ID,
		r.URL.Query().Get("q"),
		r.URL.Query().Get("folder"),
	)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, r, http.StatusNotFound, "not_found", "Folder not found.")
			return
		}
		s.internalError(w, r, err)
		return
	}
	folders, err := s.store.Folders(r.Context(), principal.Owner.ID)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, bookmarkListResponse{
		Bookmarks: bookmarks,
		Folders:   folders,
		Total:     len(bookmarks),
	})
}

func (s *Server) createBookmark(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok || !s.mutationAllowed(w, r, principal) {
		return
	}

	var input bookmarkInput
	if !decodeJSON(w, r, &input) {
		return
	}
	rawURL := strings.TrimSpace(input.URL)
	if !model.ValidHTTPURL(rawURL) {
		writeError(w, r, http.StatusBadRequest, "validation_error", "url must use http or https")
		return
	}
	if len(rawURL) > 8192 {
		writeError(w, r, http.StatusBadRequest, "validation_error", "url is too long")
		return
	}
	if len(input.Title) > 1024 {
		writeError(w, r, http.StatusBadRequest, "validation_error", "title is too long")
		return
	}

	bookmark, created, err := s.store.CreateBookmark(
		r.Context(),
		principal.Owner.ID,
		strings.TrimSpace(input.FolderID),
		input.Title,
		rawURL,
		model.NormalizeURL(rawURL),
	)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, r, http.StatusNotFound, "not_found", "Folder not found.")
			return
		}
		s.internalError(w, r, err)
		return
	}

	status := http.StatusOK
	if created {
		status = http.StatusCreated
	}
	writeJSON(w, status, bookmarkResponse{Bookmark: bookmark, Created: created})
}

func (s *Server) listFolders(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok {
		return
	}
	folders, err := s.store.Folders(r.Context(), principal.Owner.ID)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"folders": folders})
}

func (s *Server) listHistory(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok {
		return
	}
	limit := 100
	if raw := r.URL.Query().Get("limit"); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil {
			limit = parsed
		}
	}
	events, err := s.store.ListHistory(r.Context(), principal.Owner.ID, limit)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, historyResponse{Events: events})
}

func (s *Server) promoteHistory(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok || !s.mutationAllowed(w, r, principal) {
		return
	}
	event, err := s.store.GetHistoryEvent(r.Context(), principal.Owner.ID, r.PathValue("id"))
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, r, http.StatusNotFound, "not_found", "History event not found.")
			return
		}
		s.internalError(w, r, err)
		return
	}
	if !model.ValidHTTPURL(event.URL) {
		writeError(w, r, http.StatusUnprocessableEntity, "unprocessable", "This event has no promotable URL.")
		return
	}
	bookmark, created, err := s.store.CreateBookmark(
		r.Context(), principal.Owner.ID, "", event.Title, event.URL, model.NormalizeURL(event.URL),
	)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	status := http.StatusOK
	if created {
		status = http.StatusCreated
	}
	writeJSON(w, status, bookmarkResponse{Bookmark: bookmark, Created: created})
}

func (s *Server) listTabs(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok {
		return
	}
	tabs, err := s.store.ListTabs(r.Context(), principal.Owner.ID)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, tabsResponse{Tabs: tabs})
}

func (s *Server) promoteTab(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok || !s.mutationAllowed(w, r, principal) {
		return
	}
	tab, err := s.store.GetTab(r.Context(), principal.Owner.ID, r.PathValue("id"))
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, r, http.StatusNotFound, "not_found", "Tab not found.")
			return
		}
		s.internalError(w, r, err)
		return
	}
	if !model.ValidHTTPURL(tab.URL) {
		writeError(w, r, http.StatusUnprocessableEntity, "unprocessable", "This tab has no promotable URL.")
		return
	}
	bookmark, created, err := s.store.CreateBookmark(
		r.Context(), principal.Owner.ID, "", tab.Title, tab.URL, model.NormalizeURL(tab.URL),
	)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	status := http.StatusOK
	if created {
		status = http.StatusCreated
	}
	writeJSON(w, status, bookmarkResponse{Bookmark: bookmark, Created: created})
}

func (s *Server) listDevices(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.requireWeb(w, r)
	if !ok {
		return
	}
	devices, err := s.store.ListDevices(r.Context(), principal.Owner.ID)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, devicesResponse{Devices: devices})
}

func (s *Server) createPairingCode(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.requireWeb(w, r)
	if !ok || !s.mutationAllowed(w, r, principal) {
		return
	}
	code, expiresAt, err := s.store.CreatePairingCode(r.Context(), principal.Owner.ID)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, pairingCodeResponse{Code: code, ExpiresAt: expiresAt})
}

func (s *Server) pairDevice(w http.ResponseWriter, r *http.Request) {
	var input pairInput
	if !decodeJSON(w, r, &input) {
		return
	}
	input.Code = strings.TrimSpace(input.Code)
	input.Name = strings.TrimSpace(input.Name)
	if len(input.Code) < 6 || len(input.Code) > 12 {
		writeError(w, r, http.StatusBadRequest, "validation_error", "pairing code is invalid")
		return
	}
	if len(input.Name) > 80 || len(input.Browser) > 40 || len(input.Platform) > 40 {
		writeError(w, r, http.StatusBadRequest, "validation_error", "device details are too long")
		return
	}

	result, err := s.store.PairDevice(r.Context(), input.Code, input.Name, input.Browser, input.Platform)
	if err != nil {
		switch {
		case errors.Is(err, store.ErrNotFound):
			writeError(w, r, http.StatusNotFound, "pairing_code_not_found", "Pairing code not found or already used.")
		case errors.Is(err, store.ErrExpired):
			writeError(w, r, http.StatusGone, "pairing_code_expired", "Pairing code has expired.")
		default:
			s.internalError(w, r, err)
		}
		return
	}
	writeJSON(w, http.StatusCreated, result)
}

func (s *Server) revokeDevice(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.requireWeb(w, r)
	if !ok || !s.mutationAllowed(w, r, principal) {
		return
	}
	if err := s.store.RevokeDevice(r.Context(), principal.Owner.ID, r.PathValue("id")); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, r, http.StatusNotFound, "not_found", "Device not found.")
			return
		}
		s.internalError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) syncSnapshot(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok {
		return
	}
	snapshot, err := s.store.SyncSnapshot(r.Context(), principal.Owner.ID)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, snapshot)
}

func (s *Server) syncHistory(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.requireDevice(w, r)
	if !ok {
		return
	}

	var input historyBatchInput
	if !decodeJSON(w, r, &input) {
		return
	}
	if len(input.Events) == 0 {
		writeError(w, r, http.StatusBadRequest, "validation_error", "events must not be empty")
		return
	}
	if len(input.Events) > 200 {
		writeError(w, r, http.StatusBadRequest, "validation_error", "send at most 200 history events per batch")
		return
	}

	now := time.Now().UTC()
	retentionCutoff := now.Add(-time.Duration(s.cfg.HistoryRetentionDays) * 24 * time.Hour)
	events := make([]model.HistoryInput, 0, len(input.Events))
	for _, event := range input.Events {
		rawURL := strings.TrimSpace(event.URL)
		if !model.ValidHTTPURL(rawURL) {
			continue
		}
		visitedAt := now
		if event.VisitedAt != "" {
			parsed, err := time.Parse(time.RFC3339, event.VisitedAt)
			if err != nil {
				continue
			}
			visitedAt = parsed.UTC()
		}
		if visitedAt.After(now.Add(5*time.Minute)) || visitedAt.Before(retentionCutoff) {
			continue
		}
		events = append(events, model.HistoryInput{
			URL:       rawURL,
			Title:     event.Title,
			VisitedAt: visitedAt,
		})
	}
	if len(events) == 0 {
		writeError(w, r, http.StatusBadRequest, "validation_error", "no valid history events in the batch")
		return
	}

	accepted, err := s.store.AddHistoryEvents(r.Context(), principal.Owner.ID, principal.Device.ID, events)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"received": len(input.Events),
		"accepted": accepted,
		"skipped":  len(input.Events) - len(events),
	})
}

func (s *Server) syncTabs(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.requireDevice(w, r)
	if !ok {
		return
	}

	var input tabsSnapshotInput
	if !decodeJSON(w, r, &input) {
		return
	}
	if len(input.Tabs) > 100 {
		writeError(w, r, http.StatusBadRequest, "validation_error", "send at most 100 tabs per snapshot")
		return
	}

	tabs := make([]model.TabInput, 0, len(input.Tabs))
	for _, tab := range input.Tabs {
		rawURL := strings.TrimSpace(tab.URL)
		if !model.ValidHTTPURL(rawURL) {
			continue
		}
		tabs = append(tabs, model.TabInput{
			URL:    rawURL,
			Title:  tab.Title,
			Active: tab.Active,
		})
	}

	complete := true
	if input.Complete != nil {
		complete = *input.Complete
	}
	count, err := s.store.ReplaceTabs(r.Context(), principal.Owner.ID, principal.Device.ID, tabs, complete)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"tabs":     count,
		"complete": complete,
	})
}

func (s *Server) requireDevice(w http.ResponseWriter, r *http.Request) (auth.Principal, bool) {
	principal, ok := s.principal(w, r)
	if !ok {
		return auth.Principal{}, false
	}
	if principal.Device == nil {
		writeError(w, r, http.StatusForbidden, "forbidden", "This endpoint requires a paired device key.")
		return auth.Principal{}, false
	}
	return principal, true
}

func (s *Server) principal(w http.ResponseWriter, r *http.Request) (auth.Principal, bool) {
	principal, err := s.auth.Authenticate(r)
	if err != nil {
		writeError(w, r, http.StatusUnauthorized, "unauthorized", "Sign in to continue.")
		return auth.Principal{}, false
	}
	return principal, true
}

func (s *Server) requireWeb(w http.ResponseWriter, r *http.Request) (auth.Principal, bool) {
	principal, ok := s.principal(w, r)
	if !ok {
		return auth.Principal{}, false
	}
	if !principal.IsWeb() {
		writeError(w, r, http.StatusForbidden, "forbidden", "This endpoint requires a web session.")
		return auth.Principal{}, false
	}
	return principal, true
}

func (s *Server) mutationAllowed(w http.ResponseWriter, r *http.Request, principal auth.Principal) bool {
	if principal.Device != nil {
		return true
	}
	if principal.Session == nil {
		writeError(w, r, http.StatusUnauthorized, "unauthorized", "Sign in to continue.")
		return false
	}
	if !s.auth.ValidCSRF(r, *principal.Session) {
		writeError(w, r, http.StatusForbidden, "forbidden", "Missing or invalid CSRF token.")
		return false
	}
	return true
}

func (s *Server) notFound(w http.ResponseWriter, r *http.Request) {
	writeError(w, r, http.StatusNotFound, "not_found", "Endpoint not found.")
}

func (s *Server) internalError(w http.ResponseWriter, r *http.Request, err error) {
	s.logger.Error("request failed", "method", r.Method, "path", r.URL.Path, "error", err)
	writeError(w, r, http.StatusInternalServerError, "internal_error", "Something went wrong.")
}

func (s *Server) middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		requestID := requestID(r)
		w.Header().Set("X-Request-ID", requestID)

		defer func() {
			if recovered := recover(); recovered != nil {
				s.logger.Error("panic", "path", r.URL.Path, "panic", recovered)
				writeError(w, r, http.StatusInternalServerError, "internal_error", "Something went wrong.")
			}
			s.logger.Info("request",
				"method", r.Method,
				"path", r.URL.Path,
				"duration_ms", time.Since(start).Milliseconds(),
				"request_id", requestID,
			)
		}()

		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Permissions-Policy", "camera=(), microphone=(), geolocation=()")

		if !s.cors(w, r) {
			return
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) cors(w http.ResponseWriter, r *http.Request) bool {
	origin := r.Header.Get("Origin")
	if origin == "" {
		return true
	}

	allowed := origin == "http://"+r.Host || origin == "https://"+r.Host
	if !allowed {
		for _, candidate := range s.cfg.CORSOrigins {
			if origin == candidate {
				allowed = true
				break
			}
		}
	}
	if strings.HasPrefix(origin, "chrome-extension://") || strings.HasPrefix(origin, "moz-extension://") {
		allowed = true
	}
	if !allowed {
		writeError(w, r, http.StatusForbidden, "forbidden", "Origin is not allowed.")
		return false
	}

	w.Header().Set("Access-Control-Allow-Origin", origin)
	w.Header().Set("Access-Control-Allow-Credentials", "true")
	w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type, X-CSRF-Token, Authorization")
	w.Header().Set("Access-Control-Max-Age", "600")
	w.Header().Set("Vary", "Origin")
	return true
}

func decodeJSON(w http.ResponseWriter, r *http.Request, dst any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, 2<<20)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(dst); err != nil {
		message := "Malformed JSON body."
		if errors.Is(err, io.EOF) {
			message = "A JSON body is required."
		}
		writeError(w, r, http.StatusBadRequest, "validation_error", message)
		return false
	}
	return true
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func writeError(w http.ResponseWriter, r *http.Request, status int, code, message string) {
	writeJSON(w, status, errorEnvelope{
		Error: errorBody{
			Code:      code,
			Message:   message,
			RequestID: requestID(r),
		},
	})
}

func requestID(r *http.Request) string {
	if existing := r.Header.Get("X-Request-ID"); existing != "" && len(existing) <= 80 {
		return existing
	}
	buf := make([]byte, 8)
	if _, err := rand.Read(buf); err != nil {
		return "req_" + strconv.FormatInt(time.Now().UnixNano(), 36)
	}
	return "req_" + hex.EncodeToString(buf)
}
