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
	neturl "net/url"
	"runtime/debug"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/astralsync/astralsync/server/internal/auth"
	"github.com/astralsync/astralsync/server/internal/config"
	"github.com/astralsync/astralsync/server/internal/media"
	"github.com/astralsync/astralsync/server/internal/meta"
	"github.com/astralsync/astralsync/server/internal/model"
	"github.com/astralsync/astralsync/server/internal/store"
	"github.com/astralsync/astralsync/server/internal/thumb"
)

// Fetcher retrieves page metadata for a URL. It is injectable so tests do not
// touch the network.
type Fetcher func(ctx context.Context, rawURL string) (meta.Page, error)

// ImageFetcher downloads and verifies one image.
type ImageFetcher func(ctx context.Context, rawURL string, maxBytes int64) (meta.Image, error)

// Options replaces the network and disk dependencies. Zero values use the
// real implementations; a nil Media disables image caching.
type Options struct {
	Fetch      Fetcher
	FetchImage ImageFetcher
	Media      *media.Store
	// BackfillPause is the wait between bookmarks during BackfillMedia.
	// Zero means 250ms, which keeps a large backlog polite to remote sites.
	BackfillPause time.Duration
}

const (
	maxCoverBytes   = 4 << 20
	maxFaviconBytes = 256 << 10
)

type Server struct {
	cfg        config.Config
	store      *store.Store
	auth       *auth.Manager
	logger     *slog.Logger
	web        http.Handler
	fetch      Fetcher
	fetchImage ImageFetcher
	media      *media.Store
	pause      time.Duration
	handler    http.Handler
	previews   *importPreviews

	// background tracks the enrichBookmark goroutines that requests start, so
	// a caller (the tests) can wait for them before closing the store or
	// deleting the media directory they write to.
	background sync.WaitGroup
}

func New(cfg config.Config, st *store.Store, manager *auth.Manager, logger *slog.Logger, web http.Handler) http.Handler {
	opts := Options{}
	if cfg.MediaDir != "" {
		if cache, err := media.New(cfg.MediaDir); err == nil {
			opts.Media = cache
		} else if logger != nil {
			logger.Warn("image cache disabled", "error", err)
		}
	}
	return NewServer(cfg, st, manager, logger, web, opts).Handler()
}

func NewServer(cfg config.Config, st *store.Store, manager *auth.Manager, logger *slog.Logger, web http.Handler, opts Options) *Server {
	if logger == nil {
		logger = slog.Default()
	}
	if opts.Fetch == nil {
		opts.Fetch = meta.Fetch
	}
	if opts.FetchImage == nil {
		opts.FetchImage = meta.FetchImage
	}
	if opts.BackfillPause == 0 {
		opts.BackfillPause = 250 * time.Millisecond
	}
	server := &Server{
		cfg: cfg, store: st, auth: manager, logger: logger, web: web,
		fetch: opts.Fetch, fetchImage: opts.FetchImage, media: opts.Media, pause: opts.BackfillPause,
		previews: newImportPreviews(),
	}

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
	server.handler = server.middleware(root)
	return server
}

func (s *Server) Handler() http.Handler { return s.handler }

func (s *Server) register(mux *http.ServeMux, prefix string) {
	mux.HandleFunc("POST "+prefix+"/auth/login", s.login)
	mux.HandleFunc("POST "+prefix+"/auth/logout", s.logout)
	mux.HandleFunc("GET "+prefix+"/auth/me", s.me)
	mux.HandleFunc("GET "+prefix+"/auth/demo", s.demoLogin)

	mux.HandleFunc("GET "+prefix+"/overview", s.overview)
	mux.HandleFunc("GET "+prefix+"/bookmarks", s.listBookmarks)
	mux.HandleFunc("POST "+prefix+"/bookmarks", s.createBookmark)
	mux.HandleFunc("POST "+prefix+"/bookmarks/bulk-delete", s.bulkDeleteBookmarks)
	mux.HandleFunc("GET "+prefix+"/tags", s.listTags)
	mux.HandleFunc("GET "+prefix+"/bookmarks/deleted", s.listDeletedBookmarks)
	mux.HandleFunc("DELETE "+prefix+"/bookmarks/deleted", s.purgeDeletedBookmarks)
	mux.HandleFunc("DELETE "+prefix+"/bookmarks/deleted/{id}", s.purgeDeletedBookmarks)
	mux.HandleFunc("POST "+prefix+"/bookmarks/{id}/restore", s.restoreBookmark)
	mux.HandleFunc("GET "+prefix+"/bookmarks/{id}", s.getBookmark)
	mux.HandleFunc("PATCH "+prefix+"/bookmarks/{id}", s.updateBookmark)
	mux.HandleFunc("DELETE "+prefix+"/bookmarks/{id}", s.deleteBookmark)
	mux.HandleFunc("POST "+prefix+"/bookmarks/{id}/fetch-metadata", s.fetchBookmarkMetadata)
	mux.HandleFunc("GET "+prefix+"/bookmarks/{id}/cover", s.bookmarkImage(media.Cover))
	mux.HandleFunc("GET "+prefix+"/bookmarks/{id}/favicon", s.bookmarkImage(media.Favicon))
	mux.HandleFunc("GET "+prefix+"/folders", s.listFolders)
	mux.HandleFunc("POST "+prefix+"/folders", s.createFolder)
	mux.HandleFunc("PATCH "+prefix+"/folders/{id}", s.updateFolder)
	mux.HandleFunc("DELETE "+prefix+"/folders/{id}", s.deleteFolder)
	mux.HandleFunc("GET "+prefix+"/history", s.listHistory)
	mux.HandleFunc("POST "+prefix+"/history/{id}/promote", s.promoteHistory)
	mux.HandleFunc("GET "+prefix+"/tabs", s.listTabs)
	mux.HandleFunc("POST "+prefix+"/tabs/{id}/promote", s.promoteTab)

	mux.HandleFunc("POST "+prefix+"/import/preview", s.previewImport)
	mux.HandleFunc("POST "+prefix+"/import", s.applyImport)
	mux.HandleFunc("DELETE "+prefix+"/import/{id}", s.undoImport)
	mux.HandleFunc("GET "+prefix+"/export", s.exportBookmarks)

	mux.HandleFunc("GET "+prefix+"/settings", s.getSettings)
	mux.HandleFunc("PATCH "+prefix+"/settings", s.updateSettings)

	mux.HandleFunc("GET "+prefix+"/devices", s.listDevices)
	mux.HandleFunc("POST "+prefix+"/devices/pairing-code", s.createPairingCode)
	mux.HandleFunc("POST "+prefix+"/devices/pair", s.pairDevice)
	mux.HandleFunc("DELETE "+prefix+"/devices/{id}", s.revokeDevice)

	mux.HandleFunc("GET "+prefix+"/sync/snapshot", s.syncSnapshot)
	mux.HandleFunc("GET "+prefix+"/sync/changes", s.syncChanges)
	mux.HandleFunc("POST "+prefix+"/sync/ops", s.syncOps)
	mux.HandleFunc("POST "+prefix+"/sync/status", s.syncStatus)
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
	// Total is every event the vault holds, so the list can say "latest 500 of 688".
	Total int `json:"total"`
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
	// Tags are added to the bookmark; a link that is already saved keeps its
	// tags and gains these.
	Tags []model.Tag `json:"tags"`
}

type bookmarkUpdateInput struct {
	Title       string      `json:"title"`
	Description string      `json:"description"`
	FolderID    string      `json:"folderId"`
	Tags        []model.Tag `json:"tags"`
}

type bulkDeleteInput struct {
	IDs []string `json:"ids"`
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
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if !decodeJSON(w, r, &input) {
		return
	}
	if strings.TrimSpace(input.Email) == "" {
		writeError(w, r, http.StatusBadRequest, "validation_error", "email is required")
		return
	}
	if strings.TrimSpace(input.Password) == "" {
		writeError(w, r, http.StatusBadRequest, "validation_error", "password is required")
		return
	}

	client := auth.ClientAddress(r, s.cfg.TrustProxy)
	if blocked, wait := s.auth.Limiter.Blocked(client, input.Email); blocked {
		minutes := int(wait.Minutes()) + 1
		w.Header().Set("Retry-After", strconv.Itoa(int(wait.Seconds())+1))
		writeError(w, r, http.StatusTooManyRequests, "rate_limited",
			"Too many failed sign-in attempts. Try again in "+strconv.Itoa(minutes)+" min.")
		return
	}

	session, raw, err := s.auth.Login(r.Context(), input.Email, input.Password)
	if err != nil {
		if errors.Is(err, auth.ErrUnauthorized) {
			s.auth.Limiter.Fail(client, input.Email)
			writeError(w, r, http.StatusUnauthorized, "unauthorized", "Email or password is incorrect.")
			return
		}
		s.internalError(w, r, err)
		return
	}
	s.auth.Limiter.Reset(client)
	s.auth.SetCookie(w, raw)
	writeJSON(w, http.StatusOK, meResponse{
		Owner:     session.Owner,
		CSRFToken: session.CSRFToken,
		Demo:      s.cfg.DemoLogin,
	})
}

// demoLogin tells the sign-in page the demo account (R16.11). It answers only
// when ASTRALSYNC_DEMO_LOGIN is on; otherwise the route does not exist.
func (s *Server) demoLogin(w http.ResponseWriter, r *http.Request) {
	if !s.cfg.DemoLogin {
		s.notFound(w, r)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, map[string]any{
		"email":        strings.ToLower(strings.TrimSpace(s.cfg.OwnerEmail)),
		"password":     s.cfg.OwnerPassword,
		"resetMinutes": s.cfg.DemoResetMinutes,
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
		Demo:      s.cfg.DemoLogin,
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

	sort := r.URL.Query().Get("sort")
	bookmarks, err := s.store.ListBookmarks(
		r.Context(),
		principal.Owner.ID,
		r.URL.Query().Get("q"),
		r.URL.Query().Get("folder"),
		r.URL.Query().Get("tag"),
		sort,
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
	if !validTags(w, r, input.Tags) {
		return
	}

	sourceDevice := ""
	if principal.Device != nil {
		sourceDevice = principal.Device.ID
	}
	bookmark, created, err := s.store.CreateBookmarkFrom(
		r.Context(),
		principal.Owner.ID,
		sourceDevice,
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
	if len(input.Tags) > 0 {
		tagged, err := s.store.AddTags(r.Context(), principal.Owner.ID, bookmark.ID, input.Tags)
		if err != nil {
			s.internalError(w, r, err)
			return
		}
		bookmark = tagged
		logAttrs(r, "tags", len(input.Tags))
	}

	status := http.StatusOK
	if created {
		status = http.StatusCreated
	}
	writeJSON(w, status, bookmarkResponse{Bookmark: bookmark, Created: created})

	// Kick off background metadata fetch for new bookmarks.
	if created {
		s.enrichInBackground(bookmark.ID, principal.Owner.ID, rawURL)
	}
}

// maxTags and maxTagLength bound the tags of one bookmark.
const (
	maxTags      = 50
	maxTagLength = 64
)

func validTags(w http.ResponseWriter, r *http.Request, tags []model.Tag) bool {
	if len(tags) > maxTags {
		writeError(w, r, http.StatusBadRequest, "validation_error", "too many tags")
		return false
	}
	for _, tag := range tags {
		if len(strings.TrimSpace(tag.Name)) > maxTagLength {
			writeError(w, r, http.StatusBadRequest, "validation_error", "tag is too long")
			return false
		}
	}
	return true
}

func (s *Server) listTags(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok {
		return
	}
	tags, err := s.store.TagCounts(r.Context(), principal.Owner.ID)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	logAttrs(r, "returned", len(tags))
	writeJSON(w, http.StatusOK, map[string]any{"tags": tags})
}

func (s *Server) getBookmark(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok {
		return
	}
	bookmark, err := s.store.GetBookmark(r.Context(), principal.Owner.ID, r.PathValue("id"))
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, r, http.StatusNotFound, "not_found", "Bookmark not found.")
			return
		}
		s.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, bookmarkResponse{Bookmark: bookmark, Created: false})
}

func (s *Server) updateBookmark(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok || !s.mutationAllowed(w, r, principal) {
		return
	}

	var input bookmarkUpdateInput
	if !decodeJSON(w, r, &input) {
		return
	}
	title := strings.TrimSpace(input.Title)
	if title == "" {
		writeError(w, r, http.StatusBadRequest, "validation_error", "title is required")
		return
	}
	if len(title) > 1024 {
		writeError(w, r, http.StatusBadRequest, "validation_error", "title is too long")
		return
	}
	if len(input.Description) > 4096 {
		writeError(w, r, http.StatusBadRequest, "validation_error", "description is too long")
		return
	}
	if !validTags(w, r, input.Tags) {
		return
	}

	bookmark, err := s.store.UpdateBookmark(
		r.Context(),
		principal.Owner.ID,
		r.PathValue("id"),
		title,
		input.Description,
		input.FolderID,
		input.Tags,
	)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, r, http.StatusNotFound, "not_found", "Bookmark not found.")
			return
		}
		s.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, bookmarkResponse{Bookmark: bookmark, Created: false})
}

func (s *Server) deleteBookmark(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok || !s.mutationAllowed(w, r, principal) {
		return
	}
	id := r.PathValue("id")
	if err := s.store.DeleteBookmark(r.Context(), principal.Owner.ID, id); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, r, http.StatusNotFound, "not_found", "Bookmark not found.")
			return
		}
		s.internalError(w, r, err)
		return
	}
	if s.media != nil {
		s.media.Remove(id)
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) bulkDeleteBookmarks(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok || !s.mutationAllowed(w, r, principal) {
		return
	}
	var input bulkDeleteInput
	if !decodeJSON(w, r, &input) {
		return
	}
	if len(input.IDs) == 0 {
		writeError(w, r, http.StatusBadRequest, "validation_error", "ids must not be empty")
		return
	}
	if len(input.IDs) > 200 {
		writeError(w, r, http.StatusBadRequest, "validation_error", "at most 200 bookmarks per bulk operation")
		return
	}
	deleted, err := s.store.BulkDeleteBookmarks(r.Context(), principal.Owner.ID, input.IDs)
	if s.media != nil {
		for _, id := range deleted {
			s.media.Remove(id)
		}
	}
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"deleted": len(deleted)})
}

func (s *Server) fetchBookmarkMetadata(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok || !s.mutationAllowed(w, r, principal) {
		return
	}
	bookmark, err := s.store.GetBookmark(r.Context(), principal.Owner.ID, r.PathValue("id"))
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, r, http.StatusNotFound, "not_found", "Bookmark not found.")
			return
		}
		s.internalError(w, r, err)
		return
	}
	s.enrichInBackground(bookmark.ID, principal.Owner.ID, bookmark.URL)
	writeJSON(w, http.StatusAccepted, map[string]string{"status": "queued"})
}

// enrichInBackground runs enrichBookmark off the request path and records it,
// so Wait can drain it.
func (s *Server) enrichInBackground(id, ownerID, rawURL string) {
	s.background.Add(1)
	go func() {
		defer s.background.Done()
		s.enrichBookmark(id, ownerID, rawURL)
	}()
}

// Wait blocks until every enrichment started by a request has finished. Stop
// accepting requests first: a new request may start more work.
func (s *Server) Wait() { s.background.Wait() }

// enrichBookmark fetches page metadata, caches its images locally, and records
// that the bookmark has been processed. Partial results are kept.
func (s *Server) enrichBookmark(id, ownerID, rawURL string) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	// A blocked or failed fetch can still return a favicon guess.
	page, err := s.fetch(ctx, rawURL)
	if err != nil {
		s.logger.Info("metadata fetch incomplete", "id", id, "error", err)
	}

	updateTitle := ""
	if page.Title != "" {
		// Only replace the title if it is still the auto-generated one.
		if bm, getErr := s.store.GetBookmark(ctx, ownerID, id); getErr == nil && bm.Title == model.TitleFromURL(rawURL) {
			updateTitle = page.Title
		}
	}
	if err := s.store.SetBookmarkMeta(ctx, ownerID, id, page.FaviconURL, page.CoverURL, page.Description, updateTitle); err != nil {
		s.logger.Info("metadata store failed", "id", id, "error", err)
	}

	// Like Shiori: the page's cover first, then its icon as a card. Icons a
	// site serves without declaring them are tried last; thumb.Cover rejects
	// ones too small to make a card.
	covers := []imageCandidate{{url: page.CoverURL}, {url: page.IconURL, fromIcon: true}}
	for _, guess := range originIcons(rawURL) {
		covers = append(covers, imageCandidate{url: guess, fromIcon: true})
	}
	s.cacheImage(ctx, ownerID, id, media.Cover, covers, maxCoverBytes)
	s.cacheImage(ctx, ownerID, id, media.Favicon, faviconCandidates(rawURL, page.FaviconURL), maxFaviconBytes)

	if err := s.store.MarkMetaChecked(ctx, ownerID, id); err != nil {
		s.logger.Info("metadata stamp failed", "id", id, "error", err)
	}
}

// imageCandidate is one URL to try for a cached image.
type imageCandidate struct {
	url string
	// fromIcon marks a site icon standing in for a missing cover.
	fromIcon bool
}

// originIcons are the icon paths browsers look for at a site's root.
func originIcons(pageURL string) []string {
	u, err := neturl.Parse(pageURL)
	if err != nil || u.Host == "" {
		return nil
	}
	root := func(path string) string { return (&neturl.URL{Scheme: u.Scheme, Host: u.Host, Path: path}).String() }
	return []string{root("/apple-touch-icon.png"), root("/favicon.ico")}
}

// faviconCandidates tries the page's declared icon first, then the site root.
func faviconCandidates(pageURL, declared string) []imageCandidate {
	candidates := []imageCandidate{{url: declared}}
	if u, err := neturl.Parse(pageURL); err == nil && u.Host != "" {
		candidates = append(candidates, imageCandidate{url: (&neturl.URL{Scheme: u.Scheme, Host: u.Host, Path: "/favicon.ico"}).String()})
	}
	return candidates
}

// cacheImage downloads the first candidate that is a valid image. Covers go
// through thumb.Cover (re-encoded, capped, or turned into a card). If the
// bookmark vanished while downloading, the file is removed again.
func (s *Server) cacheImage(ctx context.Context, ownerID, id string, kind media.Kind, candidates []imageCandidate, maxBytes int64) {
	if s.media == nil {
		return
	}
	tried := map[string]bool{}
	for _, candidate := range candidates {
		if candidate.url == "" || tried[candidate.url] {
			continue
		}
		tried[candidate.url] = true

		img, err := s.fetchImage(ctx, candidate.url, maxBytes)
		if err != nil {
			s.logger.Debug("image download failed", "id", id, "kind", string(kind), "error", err)
			continue
		}
		data, mime := img.Data, img.MIME
		if kind == media.Cover {
			data, mime, err = thumb.Cover(img.Data, img.MIME, candidate.fromIcon)
			if err != nil {
				s.logger.Debug("cover processing failed", "id", id, "error", err)
				continue
			}
		}
		if err := s.media.Save(id, kind, data); err != nil {
			s.logger.Info("image save failed", "id", id, "kind", string(kind), "error", err)
			return
		}
		if err := s.store.SetBookmarkMedia(ctx, ownerID, id, string(kind), mime); err != nil {
			if errors.Is(err, store.ErrNotFound) {
				s.media.Remove(id)
			} else {
				s.logger.Info("image record failed", "id", id, "kind", string(kind), "error", err)
			}
		}
		return
	}
}

// BackfillMedia processes bookmarks the metadata pipeline has never seen, such
// as ones saved before image caching existed. It runs one at a time and stops
// when ctx is cancelled.
func (s *Server) BackfillMedia(ctx context.Context) {
	targets, err := s.store.BookmarksNeedingMeta(ctx, 1000)
	if err != nil {
		s.logger.Info("media backfill skipped", "error", err)
		return
	}
	if len(targets) > 0 {
		s.logger.Info("media backfill started", "bookmarks", len(targets))
	}
	for _, target := range targets {
		if ctx.Err() != nil {
			return
		}
		s.enrichBookmark(target.ID, target.OwnerID, target.URL)
		select {
		case <-ctx.Done():
			return
		case <-time.After(s.pause):
		}
	}
}

// bookmarkImage serves a cached cover or favicon to a signed-in browser or a
// paired device. The type was verified from the bytes when it was stored.
func (s *Server) bookmarkImage(kind media.Kind) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		principal, ok := s.principal(w, r)
		if !ok {
			return
		}
		if s.media == nil {
			writeError(w, r, http.StatusNotFound, "not_found", "Image not found.")
			return
		}
		id := r.PathValue("id")
		mime, err := s.store.BookmarkMediaMIME(r.Context(), principal.Owner.ID, id, string(kind))
		if err != nil {
			if errors.Is(err, store.ErrNotFound) {
				writeError(w, r, http.StatusNotFound, "not_found", "Image not found.")
				return
			}
			s.internalError(w, r, err)
			return
		}
		file, info, err := s.media.Open(id, kind)
		if err != nil {
			writeError(w, r, http.StatusNotFound, "not_found", "Image not found.")
			return
		}
		defer file.Close()

		w.Header().Set("Content-Type", mime)
		w.Header().Set("Cache-Control", "private, max-age=86400")
		// Even if opened directly, a stored SVG cannot run script or load anything.
		w.Header().Set("Content-Security-Policy", "sandbox; default-src 'none'; style-src 'unsafe-inline'")
		w.Header().Set("Content-Disposition", "inline")
		http.ServeContent(w, r, "", info.ModTime(), file)
	}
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
	limit := store.DefaultHistoryLimit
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
	total, err := s.store.CountHistory(r.Context(), principal.Owner.ID)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, historyResponse{Events: events, Total: total})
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
	bookmark, created, err := s.store.CreateBookmarkFrom(
		r.Context(), principal.Owner.ID, event.DeviceID, "", event.Title, event.URL, model.NormalizeURL(event.URL),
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
	bookmark, created, err := s.store.CreateBookmarkFrom(
		r.Context(), principal.Owner.ID, tab.DeviceID, "", tab.Title, tab.URL, model.NormalizeURL(tab.URL),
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

	client := auth.ClientAddress(r, s.cfg.TrustProxy)
	if blocked, wait := s.auth.PairLimiter.Blocked(client); blocked {
		w.Header().Set("Retry-After", strconv.Itoa(int(wait.Seconds())+1))
		writeError(w, r, http.StatusTooManyRequests, "rate_limited",
			"Too many wrong pairing codes. Wait a few minutes, then generate a new code.")
		return
	}

	result, err := s.store.PairDevice(r.Context(), input.Code, input.Name, input.Browser, input.Platform)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) || errors.Is(err, store.ErrExpired) {
			s.auth.PairLimiter.Fail(client)
		}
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
	s.auth.PairLimiter.Reset(client)
	logAttrs(r, "paired_device", result.Device.ID, "device_name", result.Device.Name,
		"browser", result.Device.Browser, "platform", result.Device.Platform)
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
	retentionDays, err := s.store.HistoryRetentionDays(r.Context(), principal.Owner.ID, s.cfg.HistoryRetentionDays)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	retentionCutoff := now.Add(-time.Duration(retentionDays) * 24 * time.Hour)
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
	logAttrs(r, "received", len(input.Events), "accepted", accepted, "skipped", len(input.Events)-len(events))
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
	logAttrs(r, "received", len(input.Tabs), "stored", count, "complete", complete)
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
		if info := infoFrom(r); info != nil {
			info.authErr = authFailure(r)
		}
		writeError(w, r, http.StatusUnauthorized, "unauthorized", "Sign in to continue.")
		return auth.Principal{}, false
	}
	if info := infoFrom(r); info != nil {
		info.setPrincipal(principal)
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
	s.logger.Error("request failed", "method", r.Method, "path", r.URL.Path, "request_id", requestID(r), "error", err)
	writeError(w, r, http.StatusInternalServerError, "internal_error", "Something went wrong.")
}

func (s *Server) middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		id := requestID(r)
		// Pin the id on the request so error bodies and the log line agree.
		r.Header.Set("X-Request-ID", id)
		w.Header().Set("X-Request-ID", id)
		r, info := withReqInfo(r)
		sw := &statusWriter{ResponseWriter: w}
		w = sw

		defer func() {
			if recovered := recover(); recovered != nil {
				s.logger.Error("panic", "method", r.Method, "path", r.URL.Path,
					"request_id", id, "panic", recovered, "stack", string(debug.Stack()))
				if sw.status == 0 {
					writeError(w, r, http.StatusInternalServerError, "internal_error", "Something went wrong.")
				}
			}
			status := sw.status
			if status == 0 {
				status = http.StatusOK
			}
			attrs := []any{
				"method", r.Method,
				"path", r.URL.Path,
				"status", status,
				"duration_ms", time.Since(start).Milliseconds(),
				"bytes", sw.bytes,
			}
			if info.actor != "" {
				attrs = append(attrs, "auth", info.actor)
			}
			if info.device != "" {
				attrs = append(attrs, "device", info.device, "device_name", info.name)
			}
			if status >= 400 {
				attrs = append(attrs, "client", auth.ClientAddress(r, s.cfg.TrustProxy))
				if origin := r.Header.Get("Origin"); origin != "" {
					attrs = append(attrs, "origin", origin)
				}
				if info.authErr != "" {
					attrs = append(attrs, "auth_error", info.authErr)
				}
				if info.errCode != "" {
					attrs = append(attrs, "error_code", info.errCode, "error", info.errMsg)
				}
			}
			attrs = append(attrs, info.attrs...)
			attrs = append(attrs, "request_id", id)
			s.logger.Log(r.Context(), requestLevel(status, r.URL.Path), "request", attrs...)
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
	if info := infoFrom(r); info != nil {
		info.errCode, info.errMsg = code, message
	}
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
