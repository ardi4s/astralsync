package api

import (
	"errors"
	"net/http"

	"github.com/astralsync/astralsync/server/internal/store"
)

type folderCreateInput struct {
	Name     string  `json:"name"`
	ParentID *string `json:"parentId"`
	Position *int    `json:"position"`
}

// folderPatchInput leaves a field alone when it is absent. A parentId of ""
// moves the folder to the top level.
type folderPatchInput struct {
	Name     *string `json:"name"`
	ParentID *string `json:"parentId"`
	Position *int    `json:"position"`
}

func (s *Server) createFolder(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok || !s.mutationAllowed(w, r, principal) {
		return
	}
	var input folderCreateInput
	if !decodeJSON(w, r, &input) {
		return
	}
	parent := input.ParentID
	if parent != nil && *parent == "" {
		parent = nil
	}
	folder, err := s.store.CreateFolder(r.Context(), principal.Owner.ID, parent, input.Name, input.Position)
	if err != nil {
		s.folderError(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"folder": folder})
}

func (s *Server) updateFolder(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok || !s.mutationAllowed(w, r, principal) {
		return
	}
	var input folderPatchInput
	if !decodeJSON(w, r, &input) {
		return
	}
	folder, err := s.store.UpdateFolder(r.Context(), principal.Owner.ID, r.PathValue("id"), store.FolderPatch{
		Name:     input.Name,
		ParentID: input.ParentID,
		Position: input.Position,
	})
	if err != nil {
		s.folderError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"folder": folder})
}

func (s *Server) deleteFolder(w http.ResponseWriter, r *http.Request) {
	principal, ok := s.principal(w, r)
	if !ok || !s.mutationAllowed(w, r, principal) {
		return
	}
	cascade := r.URL.Query().Get("cascade") == "true"
	deleted, err := s.store.DeleteFolder(r.Context(), principal.Owner.ID, r.PathValue("id"), cascade)
	if err != nil {
		s.folderError(w, r, err)
		return
	}
	s.removeMedia(deleted)
	w.WriteHeader(http.StatusNoContent)
}

// removeMedia drops the cached images of deleted bookmarks. Every path that
// deletes bookmarks calls it; a restore fetches the images again.
func (s *Server) removeMedia(ids []string) {
	if s.media == nil {
		return
	}
	for _, id := range ids {
		s.media.Remove(id)
	}
}

// folderError maps store failures to the error envelope.
func (s *Server) folderError(w http.ResponseWriter, r *http.Request, err error) {
	var ruleErr *store.RuleError
	switch {
	case errors.Is(err, store.ErrNotFound):
		writeError(w, r, http.StatusNotFound, "not_found", "Folder not found.")
	case errors.As(err, &ruleErr):
		switch ruleErr.Kind {
		case store.RuleConflict:
			writeError(w, r, http.StatusConflict, "conflict", ruleErr.Message)
		case store.RuleForbidden:
			writeError(w, r, http.StatusUnprocessableEntity, "unprocessable", ruleErr.Message)
		default:
			writeError(w, r, http.StatusBadRequest, "validation_error", ruleErr.Message)
		}
	default:
		s.internalError(w, r, err)
	}
}
