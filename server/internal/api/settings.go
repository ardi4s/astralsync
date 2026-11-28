package api

import (
	"errors"
	"net/http"
	"time"

	"github.com/astralsync/astralsync/server/internal/store"
)

type settingsResponse struct {
	// HistoryRetentionDays: visits older than this are deleted.
	HistoryRetentionDays int `json:"historyRetentionDays"`
}

type settingsInput struct {
	HistoryRetentionDays *int `json:"historyRetentionDays"`
	// Confirm accepts the deletion of visits older than the new retention.
	Confirm bool `json:"confirm"`
}

func (s *Server) getSettings(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok {
		return
	}
	days, err := s.store.HistoryRetentionDays(r.Context(), principal.Owner.ID, s.cfg.HistoryRetentionDays)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, settingsResponse{HistoryRetentionDays: days})
}

// updateSettings changes the owner's settings. Shortening history retention deletes the visits that
// fall outside it, so it answers 409 confirm_required with the count until it is sent with confirm.
func (s *Server) updateSettings(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.requireWeb(w, r)
	if !ok || !s.mutationAllowed(w, r, principal) {
		return
	}
	var input settingsInput
	if !decodeJSON(w, r, &input) {
		return
	}
	if input.HistoryRetentionDays == nil {
		writeError(w, r, http.StatusBadRequest, "validation_error", "Nothing to change.")
		return
	}
	deleted, err := s.store.SetHistoryRetention(r.Context(), principal.Owner.ID, *input.HistoryRetentionDays, input.Confirm, time.Now())
	var confirmErr *store.ConfirmError
	var ruleErr *store.RuleError
	switch {
	case errors.As(err, &confirmErr):
		writeError(w, r, http.StatusConflict, "confirm_required", confirmErr.Error())
		return
	case errors.As(err, &ruleErr):
		writeError(w, r, http.StatusBadRequest, "validation_error", ruleErr.Message)
		return
	case err != nil:
		s.internalError(w, r, err)
		return
	}
	logAttrs(r, "history_retention_days", *input.HistoryRetentionDays, "history_deleted", deleted)
	writeJSON(w, http.StatusOK, map[string]any{"historyRetentionDays": *input.HistoryRetentionDays, "deleted": deleted})
}
