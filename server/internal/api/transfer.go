package api

import (
	"bytes"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"io"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/astralsync/astralsync/server/internal/store"
	"github.com/astralsync/astralsync/server/internal/transfer"
)

const (
	previewTTL     = 15 * time.Minute
	previewCap     = 4
	previewSamples = 5
)

// importPreviews holds parsed previews in memory until they are applied or
// expire. A restart loses them; the client previews again.
type importPreviews struct {
	mu    sync.Mutex
	items map[string]*pendingImport
}

type pendingImport struct {
	ownerID  string
	plan     *transfer.Plan
	parentID *string
	expires  time.Time
	created  time.Time
}

func newImportPreviews() *importPreviews {
	return &importPreviews{items: map[string]*pendingImport{}}
}

func (p *importPreviews) put(item *pendingImport) string {
	buf := make([]byte, 12)
	_, _ = rand.Read(buf)
	id := "imp_" + hex.EncodeToString(buf)
	now := time.Now()
	item.created, item.expires = now, now.Add(previewTTL)

	p.mu.Lock()
	defer p.mu.Unlock()
	for key, v := range p.items {
		if now.After(v.expires) {
			delete(p.items, key)
		}
	}
	for len(p.items) >= previewCap {
		oldest, oldestAt := "", now.Add(time.Hour)
		for key, v := range p.items {
			if v.created.Before(oldestAt) {
				oldest, oldestAt = key, v.created
			}
		}
		delete(p.items, oldest)
	}
	p.items[id] = item
	return id
}

// take returns and removes a live preview that belongs to ownerID.
func (p *importPreviews) take(id, ownerID string) (*pendingImport, bool) {
	p.mu.Lock()
	defer p.mu.Unlock()
	item, ok := p.items[id]
	if !ok || time.Now().After(item.expires) || item.ownerID != ownerID {
		delete(p.items, id)
		return nil, false
	}
	delete(p.items, id)
	return item, true
}

type formatInfo struct {
	ID    string `json:"id"`
	Label string `json:"label"`
}

type previewSample struct {
	Title  string `json:"title"`
	URL    string `json:"url"`
	Folder string `json:"folder"`
}

type previewResponse struct {
	PreviewID string          `json:"previewId"`
	Format    formatInfo      `json:"format"`
	Formats   []formatInfo    `json:"formats"`
	Counts    transfer.Counts `json:"counts"`
	Samples   []previewSample `json:"samples"`
	ExpiresAt string          `json:"expiresAt"`
}

func listFormats() []formatInfo {
	out := []formatInfo{}
	for _, f := range transfer.Formats() {
		out = append(out, formatInfo{ID: f.ID, Label: f.Label})
	}
	return out
}

// previewImport reads the uploaded file (the request body), detects or takes
// the format, and returns what an import would do. It writes nothing.
func (s *Server) previewImport(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok || !s.mutationAllowed(w, r, principal) {
		return
	}
	owner := principal.Owner.ID
	ctx := r.Context()

	var parent *string
	if v := strings.TrimSpace(r.URL.Query().Get("parentId")); v != "" {
		parent = &v
	}
	budget, err := s.store.ImportDepthBudget(ctx, owner, parent)
	if errors.Is(err, store.ErrNotFound) {
		writeError(w, r, http.StatusNotFound, "not_found", "Folder not found.")
		return
	}
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	if budget < 1 {
		writeError(w, r, http.StatusBadRequest, "validation_error", "That folder is nested too deeply to import into.")
		return
	}

	// The server's 15s read timeout is too short for a large file on a slow
	// phone connection; give this one request two minutes.
	_ = http.NewResponseController(w).SetReadDeadline(time.Now().Add(2 * time.Minute))
	limit := s.cfg.ImportMaxBytes()
	r.Body = http.MaxBytesReader(w, r.Body, limit)
	data, err := io.ReadAll(r.Body)
	if err != nil {
		var tooBig *http.MaxBytesError
		if errors.As(err, &tooBig) {
			writeError(w, r, http.StatusRequestEntityTooLarge, "file_too_large",
				"The file is larger than the import limit of "+humanMB(limit)+".")
			return
		}
		writeError(w, r, http.StatusBadRequest, "validation_error", "The file could not be read.")
		return
	}
	if len(strings.TrimSpace(string(data))) == 0 {
		writeError(w, r, http.StatusBadRequest, "validation_error", "The file is empty.")
		return
	}

	var format *transfer.Format
	if id := r.URL.Query().Get("format"); id != "" {
		if format = transfer.ByID(id); format == nil {
			writeError(w, r, http.StatusBadRequest, "validation_error", "Unknown import format.")
			return
		}
	} else if format = transfer.Detect(data); format == nil {
		writeError(w, r, http.StatusUnprocessableEntity, "unknown_format",
			"This file is not a supported bookmark export. Choose a format, or see the list of supported ones.")
		return
	}
	tree, err := format.Parse(data)
	if err != nil {
		writeError(w, r, http.StatusUnprocessableEntity, "unreadable_file",
			"The file could not be read as "+format.Label+".")
		return
	}

	existing, err := s.store.ExistingNormalizedURLs(ctx, owner)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	plan := tree.Plan(format.ID, transfer.Options{Existing: existing, MaxDepth: budget})
	previewID := s.previews.put(&pendingImport{ownerID: owner, plan: plan, parentID: parent})

	samples := []previewSample{}
	for i := 0; i < len(plan.Items) && i < previewSamples; i++ {
		item := plan.Items[i]
		samples = append(samples, previewSample{Title: item.Title, URL: item.URL, Folder: strings.Join(item.Path, " / ")})
	}
	skipped := 0
	for _, n := range plan.Counts.Skipped {
		skipped += n
	}
	logAttrs(r, "import_format", format.ID, "found", plan.Counts.Total, "new", plan.Counts.New, "skipped", skipped)
	writeJSON(w, http.StatusOK, previewResponse{
		PreviewID: previewID,
		Format:    formatInfo{ID: format.ID, Label: format.Label},
		Formats:   listFormats(),
		Counts:    plan.Counts,
		Samples:   samples,
		ExpiresAt: time.Now().Add(previewTTL).UTC().Format(time.RFC3339),
	})
}

type applyImportInput struct {
	PreviewID string `json:"previewId"`
	Name      string `json:"name"`
}

// applyImport writes a previewed import.
func (s *Server) applyImport(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok || !s.mutationAllowed(w, r, principal) {
		return
	}
	var input applyImportInput
	if !decodeJSON(w, r, &input) {
		return
	}
	pending, ok := s.previews.take(input.PreviewID, principal.Owner.ID)
	if !ok {
		writeError(w, r, http.StatusGone, "preview_expired", "This preview has expired. Choose the file again.")
		return
	}
	if pending.plan.Counts.New == 0 {
		writeError(w, r, http.StatusUnprocessableEntity, "nothing_to_import", "There is nothing new to import in this file.")
		return
	}
	name := strings.TrimSpace(input.Name)
	if name == "" {
		name = "Imported " + time.Now().UTC().Format("2006-01-02")
	}
	result, err := s.store.ApplyImport(r.Context(), principal.Owner.ID, pending.plan, pending.parentID, name)
	if err != nil {
		s.folderError(w, r, err)
		return
	}
	logAttrs(r, "import_format", pending.plan.Format, "import_id", result.ID,
		"folders", result.Folders, "bookmarks", result.Bookmarks, "duplicates", result.Duplicates)
	writeJSON(w, http.StatusCreated, map[string]any{"import": result})
}

// undoImport moves an import's bookmarks to Recently deleted.
func (s *Server) undoImport(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok || !s.mutationAllowed(w, r, principal) {
		return
	}
	result, err := s.store.UndoImport(r.Context(), principal.Owner.ID, r.PathValue("id"))
	switch {
	case errors.Is(err, store.ErrNotFound):
		writeError(w, r, http.StatusNotFound, "not_found", "Import not found.")
		return
	case errors.Is(err, store.ErrConflict):
		writeError(w, r, http.StatusConflict, "conflict", "This import was already undone.")
		return
	case err != nil:
		s.internalError(w, r, err)
		return
	}
	s.removeMedia(result.BookmarkIDs)
	logAttrs(r, "import_id", r.PathValue("id"), "bookmarks", result.Bookmarks, "folders", result.Folders)
	writeJSON(w, http.StatusOK, map[string]any{"undone": result})
}

func humanMB(n int64) string {
	mb := n >> 20
	if mb < 1 {
		mb = 1
	}
	return strconv.FormatInt(mb, 10) + " MB"
}

// exportBookmarks streams the vault's folders and bookmarks as a download.
// ?format= is netscape-html (default), csv or astralsync-json; ?folderId=
// limits it to one folder and its subfolders.
func (s *Server) exportBookmarks(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok {
		return
	}
	format := r.URL.Query().Get("format")
	if format == "" {
		format = transfer.ExportNetscape
	}
	contentType, ext, valid := transfer.Meta(format)
	if !valid {
		writeError(w, r, http.StatusBadRequest, "validation_error", "Unknown export format.")
		return
	}
	set, err := s.store.ExportSet(r.Context(), principal.Owner.ID, strings.TrimSpace(r.URL.Query().Get("folderId")))
	if errors.Is(err, store.ErrNotFound) {
		writeError(w, r, http.StatusNotFound, "not_found", "Folder not found.")
		return
	}
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	var body bytes.Buffer
	now := time.Now().UTC()
	if err := transfer.Write(&body, format, set, now); err != nil {
		s.internalError(w, r, err)
		return
	}
	logAttrs(r, "export_format", format, "folders", len(set.Folders), "bookmarks", len(set.Bookmarks))
	w.Header().Set("Content-Type", contentType)
	w.Header().Set("Content-Disposition", `attachment; filename="astralsync-`+now.Format("2006-01-02")+`.`+ext+`"`)
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(body.Bytes())
}
