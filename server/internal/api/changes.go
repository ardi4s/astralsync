package api

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/astralsync/astralsync/server/internal/store"
)

// syncChanges returns the change feed after a cursor. A cursor older than the
// retained log answers 410 so the device resyncs from a snapshot.
func (s *Server) syncChanges(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok {
		return
	}
	var since int64
	if raw := r.URL.Query().Get("since"); raw != "" {
		parsed, err := strconv.ParseInt(raw, 10, 64)
		if err != nil || parsed < 0 {
			writeError(w, r, http.StatusBadRequest, "validation_error", "since must be a non-negative integer")
			return
		}
		since = parsed
	}
	limit := 0
	if raw := r.URL.Query().Get("limit"); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil || parsed < 1 {
			writeError(w, r, http.StatusBadRequest, "validation_error", "limit must be a positive integer")
			return
		}
		limit = parsed
	}

	page, err := s.store.Changes(r.Context(), principal.Owner.ID, since, limit)
	if err != nil {
		if errors.Is(err, store.ErrCursorExpired) {
			logAttrs(r, "since", since)
			writeError(w, r, http.StatusGone, "cursor_expired",
				"This cursor is older than the retained change history. Fetch a new snapshot.")
			return
		}
		s.internalError(w, r, err)
		return
	}
	logAttrs(r, "since", since, "returned", len(page.Changes), "cursor", page.Cursor, "has_more", page.HasMore)
	writeJSON(w, http.StatusOK, page)
}

// PurgeExpired drops tombstones, change-log entries and operation results past
// retention, and the cached images of the purged bookmarks.
func (s *Server) PurgeExpired(ctx context.Context, now time.Time) (store.PurgeResult, error) {
	result, err := s.store.PurgeExpired(ctx, now, store.TombstoneRetention)
	if err != nil {
		return result, err
	}
	s.removeMedia(result.BookmarkIDs)
	// Visits older than each owner's history retention (R6.7).
	history, err := s.store.PurgeHistory(ctx, now, s.cfg.HistoryRetentionDays)
	result.History = history
	return result, err
}

func (s *Server) listDeletedBookmarks(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok {
		return
	}
	deleted, err := s.store.ListDeletedBookmarks(r.Context(), principal.Owner.ID, 500)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"bookmarks":     deleted,
		"retentionDays": int(store.TombstoneRetention.Hours() / 24),
	})
}

// purgeDeletedBookmarks removes bookmarks from Recently deleted for good: one (`/deleted/{id}`)
// or all of them (`/deleted`). Only the signed-in owner can do this; it cannot be undone.
func (s *Server) purgeDeletedBookmarks(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.requireWeb(w, r)
	if !ok || !s.mutationAllowed(w, r, principal) {
		return
	}
	var ids []string
	if id := r.PathValue("id"); id != "" {
		ids = []string{id}
	}
	removed, err := s.store.PurgeDeletedBookmarks(r.Context(), principal.Owner.ID, ids)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	if len(ids) == 1 && len(removed) == 0 {
		writeError(w, r, http.StatusNotFound, "not_found", "Deleted bookmark not found.")
		return
	}
	s.removeMedia(removed)
	logAttrs(r, "purged", len(removed))
	writeJSON(w, http.StatusOK, map[string]any{"purged": len(removed)})
}

func (s *Server) restoreBookmark(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok || !s.mutationAllowed(w, r, principal) {
		return
	}
	bookmark, err := s.store.RestoreBookmark(r.Context(), principal.Owner.ID, r.PathValue("id"))
	if err != nil {
		var ruleErr *store.RuleError
		switch {
		case errors.Is(err, store.ErrNotFound):
			writeError(w, r, http.StatusNotFound, "not_found", "Deleted bookmark not found.")
		case errors.As(err, &ruleErr):
			writeError(w, r, http.StatusConflict, "conflict", ruleErr.Message)
		default:
			s.internalError(w, r, err)
		}
		return
	}
	writeJSON(w, http.StatusOK, bookmarkResponse{Bookmark: bookmark, Created: false})

	// Cached images were removed with the bookmark; fetch them again.
	s.enrichInBackground(bookmark.ID, principal.Owner.ID, bookmark.URL)
}
