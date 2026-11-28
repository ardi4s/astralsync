package api

import (
	"errors"
	"net/http"

	"github.com/astralsync/astralsync/server/internal/model"
	"github.com/astralsync/astralsync/server/internal/store"
)

type opsRequest struct {
	Ops []model.SyncOp `json:"ops"`
	// Confirm lets a batch delete more than the guard allows. A device sets it
	// only after the owner approved.
	Confirm bool `json:"confirm"`
}

// syncOps applies a batch of changes from a paired device. See store.ApplyOps.
func (s *Server) syncOps(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.requireDevice(w, r)
	if !ok {
		return
	}
	var input opsRequest
	if !decodeJSON(w, r, &input) {
		return
	}

	response, err := s.store.ApplyOps(r.Context(), principal.Owner.ID, principal.Device.ID, input.Ops, input.Confirm)
	if err != nil {
		var guard *store.GuardError
		var ruleErr *store.RuleError
		switch {
		case errors.As(err, &guard):
			logAttrs(r, "error_code", "deletion_guard", "ops", len(input.Ops), "deletes", guard.Deletes, "limit", guard.Limit)
			writeJSON(w, http.StatusConflict, map[string]any{"error": map[string]any{
				"code":      "deletion_guard",
				"message":   guard.Error(),
				"requestId": requestID(r),
				"details":   map[string]int{"deletes": guard.Deletes, "limit": guard.Limit},
			}})
		case errors.As(err, &ruleErr):
			writeError(w, r, http.StatusBadRequest, "validation_error", ruleErr.Message)
		default:
			s.internalError(w, r, err)
		}
		return
	}
	counts := map[string]int{}
	for _, result := range response.Results {
		counts[result.Status]++
	}
	logAttrs(r, "ops", len(input.Ops), "confirm", input.Confirm, "cursor", response.Cursor)
	for _, status := range []string{model.OpApplied, model.OpMerged, model.OpConflict, model.OpRejected, model.OpGone} {
		if counts[status] > 0 {
			logAttrs(r, status, counts[status])
		}
	}
	writeJSON(w, http.StatusOK, response)

	// Deleted bookmarks lose their cached images, as in the dashboard.
	var deleted []string
	for i, op := range input.Ops {
		if op.Type == model.OpDeleteBookmark && i < len(response.Results) && response.Results[i].Status == model.OpApplied {
			deleted = append(deleted, op.ID)
		}
	}
	s.removeMedia(deleted)

	// New bookmarks get their cover and icon fetched in the background.
	urls := map[string]string{}
	for _, op := range input.Ops {
		if op.Type == model.OpCreateBookmark && op.URL != nil {
			urls[op.ClientOpID] = *op.URL
		}
	}
	for _, result := range response.Results {
		if result.Created && !result.Replayed {
			if rawURL, ok := urls[result.ClientOpID]; ok {
				s.enrichInBackground(result.ID, principal.Owner.ID, rawURL)
			}
		}
	}
}

type syncStatusInput struct {
	Strategy    string `json:"strategy"`
	NotifyOnly  bool   `json:"notifyOnly"`
	Pending     int    `json:"pending"`
	Ignored     int    `json:"ignored"`
	NeedsReview bool   `json:"needsReview"`
}

// syncStatus records what a paired browser reports about its bookmark sync, for
// the Devices page. Counts only.
func (s *Server) syncStatus(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.requireDevice(w, r)
	if !ok {
		return
	}
	var input syncStatusInput
	if !decodeJSON(w, r, &input) {
		return
	}
	switch input.Strategy {
	case "merge", "upload", "download":
	default:
		writeError(w, r, http.StatusBadRequest, "validation_error", "strategy must be merge, upload or download")
		return
	}
	if input.Pending < 0 || input.Pending > 1_000_000 || input.Ignored < 0 || input.Ignored > 1_000_000 {
		writeError(w, r, http.StatusBadRequest, "validation_error", "counts are out of range")
		return
	}
	logAttrs(r, "strategy", input.Strategy, "notify_only", input.NotifyOnly,
		"pending", input.Pending, "ignored", input.Ignored, "needs_review", input.NeedsReview)
	if err := s.store.ReportDeviceSync(r.Context(), principal.Owner.ID, principal.Device.ID, model.DeviceSync{
		Strategy:    input.Strategy,
		NotifyOnly:  input.NotifyOnly,
		Pending:     input.Pending,
		Ignored:     input.Ignored,
		NeedsReview: input.NeedsReview,
	}); err != nil {
		s.internalError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
