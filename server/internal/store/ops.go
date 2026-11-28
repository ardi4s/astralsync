package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/astralsync/astralsync/server/internal/model"
)

const (
	// MaxOpsPerBatch caps one POST /sync/ops request.
	MaxOpsPerBatch = 200
	// OpResultRetention is how long a device can replay an operation ID.
	OpResultRetention = 7 * 24 * time.Hour

	maxClientOpIDLength = 100
	maxBookmarkTitle    = 1024
	// minGuardDeletes is the smallest number of deletions the guard ever blocks.
	minGuardDeletes = 5
)

// GuardError is returned when a batch would delete too much at once. The device
// must ask the owner and retry with confirm set.
type GuardError struct {
	Deletes int
	Limit   int
}

func (e *GuardError) Error() string {
	return fmt.Sprintf("this batch deletes %d items, more than the %d allowed without confirmation", e.Deletes, e.Limit)
}

func isDeleteOp(kind string) bool {
	return kind == model.OpDeleteBookmark || kind == model.OpDeleteFolder
}

func validOpType(kind string) bool {
	switch kind {
	case model.OpCreateFolder, model.OpUpdateFolder, model.OpDeleteFolder,
		model.OpCreateBookmark, model.OpUpdateBookmark, model.OpDeleteBookmark, model.OpReorder:
		return true
	}
	return false
}

// ApplyOps runs a batch for one device inside a single transaction.
//
// Each operation has its own result, so a refused operation does not stop the
// others. An operation ID the device has used before returns its stored result
// and changes nothing, which makes a retry after a timeout safe. The guard
// refuses the whole batch, before any change, when it would delete more than
// max(5, 20%) of the owner's items and confirm is false.
func (s *Store) ApplyOps(ctx context.Context, ownerID, deviceID string, ops []model.SyncOp, confirm bool) (model.OpsResponse, error) {
	if len(ops) == 0 {
		return model.OpsResponse{}, rule(RuleInvalid, "ops must not be empty")
	}
	if len(ops) > MaxOpsPerBatch {
		return model.OpsResponse{}, rule(RuleInvalid, "a batch holds at most %d operations", MaxOpsPerBatch)
	}
	seen := map[string]bool{}
	for _, op := range ops {
		if op.ClientOpID == "" || len(op.ClientOpID) > maxClientOpIDLength {
			return model.OpsResponse{}, rule(RuleInvalid, "every operation needs a clientOpId of 1 to %d characters", maxClientOpIDLength)
		}
		if seen[op.ClientOpID] {
			return model.OpsResponse{}, rule(RuleInvalid, "clientOpId values must be unique within a batch")
		}
		seen[op.ClientOpID] = true
		if !validOpType(op.Type) {
			return model.OpsResponse{}, rule(RuleInvalid, "unknown operation type %q", op.Type)
		}
	}

	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return model.OpsResponse{}, err
	}
	defer func() { _ = tx.Rollback() }()

	stored, err := storedOpResults(ctx, tx, deviceID, ops)
	if err != nil {
		return model.OpsResponse{}, err
	}

	if !confirm {
		deletes := 0
		for _, op := range ops {
			if _, replay := stored[op.ClientOpID]; !replay && isDeleteOp(op.Type) {
				deletes++
			}
		}
		if deletes > 0 {
			var total int
			if err := tx.QueryRowContext(ctx, `
				SELECT (SELECT COUNT(*) FROM bookmarks WHERE owner_id = ? AND deleted_at IS NULL)
				     + (SELECT COUNT(*) FROM folders WHERE owner_id = ? AND deleted_at IS NULL AND system_kind = 'custom')`,
				ownerID, ownerID).Scan(&total); err != nil {
				return model.OpsResponse{}, err
			}
			limit := total / 5
			if limit < minGuardDeletes {
				limit = minGuardDeletes
			}
			if deletes > limit {
				return model.OpsResponse{}, &GuardError{Deletes: deletes, Limit: limit}
			}
		}
	}

	created := map[string]string{} // clientOpId of a createFolder -> folder ID
	results := make([]model.OpResult, 0, len(ops))
	now := model.Now()
	for _, op := range ops {
		if prior, replay := stored[op.ClientOpID]; replay {
			prior.Replayed = true
			if op.Type == model.OpCreateFolder && prior.ID != "" {
				created[op.ClientOpID] = prior.ID
			}
			results = append(results, prior)
			continue
		}

		result, err := applyOp(ctx, tx, ownerID, deviceID, op, created)
		if err != nil {
			return model.OpsResponse{}, err
		}
		result.ClientOpID = op.ClientOpID
		if op.Type == model.OpCreateFolder && result.ID != "" && (result.Status == model.OpApplied || result.Status == model.OpMerged) {
			created[op.ClientOpID] = result.ID
		}
		payload, err := json.Marshal(result)
		if err != nil {
			return model.OpsResponse{}, err
		}
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO sync_ops (device_id, client_op_id, owner_id, result_json, created_at)
			VALUES (?, ?, ?, ?, ?)`, deviceID, op.ClientOpID, ownerID, string(payload), now); err != nil {
			return model.OpsResponse{}, err
		}
		results = append(results, result)
	}

	var cursor int64
	if err := tx.QueryRowContext(ctx, `
		SELECT MAX(
			COALESCE((SELECT MAX(cursor) FROM sync_changes WHERE owner_id = ?), 0),
			COALESCE((SELECT purged_through FROM sync_meta WHERE owner_id = ?), 0))`,
		ownerID, ownerID).Scan(&cursor); err != nil {
		return model.OpsResponse{}, err
	}
	if err := tx.Commit(); err != nil {
		return model.OpsResponse{}, err
	}
	return model.OpsResponse{Results: results, Cursor: cursor}, nil
}

func storedOpResults(ctx context.Context, x execer, deviceID string, ops []model.SyncOp) (map[string]model.OpResult, error) {
	out := map[string]model.OpResult{}
	for _, op := range ops {
		var payload string
		err := x.QueryRowContext(ctx,
			`SELECT result_json FROM sync_ops WHERE device_id = ? AND client_op_id = ?`,
			deviceID, op.ClientOpID).Scan(&payload)
		if errors.Is(err, sql.ErrNoRows) {
			continue
		}
		if err != nil {
			return nil, err
		}
		var result model.OpResult
		if err := json.Unmarshal([]byte(payload), &result); err != nil {
			return nil, err
		}
		out[op.ClientOpID] = result
	}
	return out, nil
}

// applyOp executes one operation. A rule or lookup failure becomes a status;
// only an unexpected database error is returned, which aborts the batch.
func applyOp(ctx context.Context, x execer, ownerID, deviceID string, op model.SyncOp, created map[string]string) (model.OpResult, error) {
	var (
		result model.OpResult
		err    error
	)
	switch op.Type {
	case model.OpCreateFolder:
		result, err = opCreateFolder(ctx, x, ownerID, op, created)
	case model.OpUpdateFolder:
		result, err = opUpdateFolder(ctx, x, ownerID, op, created)
	case model.OpDeleteFolder:
		result, err = opDeleteFolder(ctx, x, ownerID, op)
	case model.OpCreateBookmark:
		result, err = opCreateBookmark(ctx, x, ownerID, deviceID, op, created)
	case model.OpUpdateBookmark:
		result, err = opUpdateBookmark(ctx, x, ownerID, op, created)
	case model.OpDeleteBookmark:
		result, err = opDeleteBookmark(ctx, x, ownerID, op)
	case model.OpReorder:
		result, err = opReorder(ctx, x, ownerID, op, created)
	}
	if err == nil {
		return result, nil
	}

	var ruleErr *RuleError
	switch {
	case errors.Is(err, ErrNotFound):
		if isDeleteOp(op.Type) {
			// Deleting something already gone is the outcome the device wanted.
			return model.OpResult{Status: model.OpApplied, ID: op.ID, Message: "already deleted"}, nil
		}
		return model.OpResult{Status: model.OpGone, ID: op.ID, Message: "not found"}, nil
	case errors.As(err, &ruleErr):
		status := model.OpRejected
		if ruleErr.Kind == RuleConflict {
			status = model.OpConflict
		}
		return model.OpResult{Status: status, ID: op.ID, Message: ruleErr.Message}, nil
	}
	return model.OpResult{}, err
}

// resolveParent turns ParentID / ParentRef into a folder ID. nil is the top level.
func resolveRef(direct *string, ref string, created map[string]string) (*string, error) {
	if ref != "" {
		id, ok := created[ref]
		if !ok {
			return nil, rule(RuleInvalid, "unknown reference %q: it must name an earlier folder created in this batch", ref)
		}
		return &id, nil
	}
	if direct == nil || *direct == "" {
		return nil, nil
	}
	id := *direct
	return &id, nil
}

func itemVersion(ctx context.Context, x execer, table, ownerID, id string) (int, error) {
	var version int
	err := x.QueryRowContext(ctx,
		`SELECT version FROM `+table+` WHERE id = ? AND owner_id = ? AND deleted_at IS NULL`,
		id, ownerID).Scan(&version)
	if errors.Is(err, sql.ErrNoRows) {
		return 0, ErrNotFound
	}
	return version, err
}

func folderResult(ctx context.Context, x execer, ownerID, id string) (model.OpResult, error) {
	folder, err := getFolder(ctx, x, ownerID, id)
	if err != nil {
		return model.OpResult{}, err
	}
	return model.OpResult{Status: model.OpApplied, ID: id, Version: folder.Version, ParentID: folder.ParentID, Position: folder.Position}, nil
}

func bookmarkResult(ctx context.Context, x execer, ownerID, id string) (model.OpResult, error) {
	var folderID string
	var version, position int
	err := x.QueryRowContext(ctx,
		`SELECT folder_id, version, position FROM bookmarks WHERE id = ? AND owner_id = ?`,
		id, ownerID).Scan(&folderID, &version, &position)
	if errors.Is(err, sql.ErrNoRows) {
		return model.OpResult{}, ErrNotFound
	}
	if err != nil {
		return model.OpResult{}, err
	}
	return model.OpResult{Status: model.OpApplied, ID: id, Version: version, ParentID: &folderID, Position: position}, nil
}

func opCreateFolder(ctx context.Context, x execer, ownerID string, op model.SyncOp, created map[string]string) (model.OpResult, error) {
	if op.Name == nil {
		return model.OpResult{}, rule(RuleInvalid, "name is required")
	}
	parent, err := resolveRef(op.ParentID, op.ParentRef, created)
	if err != nil {
		return model.OpResult{}, err
	}
	name, err := cleanFolderName(*op.Name)
	if err != nil {
		return model.OpResult{}, err
	}

	// Two devices that create the same folder converge on one.
	tree, err := loadFolderTree(ctx, x, ownerID)
	if err != nil {
		return model.OpResult{}, err
	}
	if parent != nil && tree[*parent] == nil {
		return model.OpResult{}, ErrNotFound
	}
	for _, node := range tree {
		sameParent := (node.parent == nil) == (parent == nil) && (node.parent == nil || *node.parent == *parent)
		if sameParent && strings.EqualFold(node.name, name) {
			result, err := folderResult(ctx, x, ownerID, node.id)
			result.Status = model.OpMerged
			return result, err
		}
	}

	id, err := createFolderTx(ctx, x, ownerID, parent, name, op.Position)
	if err != nil {
		return model.OpResult{}, err
	}
	result, err := folderResult(ctx, x, ownerID, id)
	result.Created = true
	return result, err
}

func opUpdateFolder(ctx context.Context, x execer, ownerID string, op model.SyncOp, created map[string]string) (model.OpResult, error) {
	version, err := itemVersion(ctx, x, "folders", ownerID, op.ID)
	if err != nil {
		return model.OpResult{}, err
	}
	patch := FolderPatch{Name: op.Name, Position: op.Position}
	if op.ParentRef != "" || op.ParentID != nil {
		parent, err := resolveRef(op.ParentID, op.ParentRef, created)
		if err != nil {
			return model.OpResult{}, err
		}
		target := ""
		if parent != nil {
			target = *parent
		}
		patch.ParentID = &target
	}
	if _, err := updateFolderTx(ctx, x, ownerID, op.ID, patch); err != nil {
		return model.OpResult{}, err
	}
	result, err := folderResult(ctx, x, ownerID, op.ID)
	result.Stale = op.BaseVersion != nil && *op.BaseVersion < version
	return result, err
}

func opDeleteFolder(ctx context.Context, x execer, ownerID string, op model.SyncOp) (model.OpResult, error) {
	version, err := itemVersion(ctx, x, "folders", ownerID, op.ID)
	if err != nil {
		return model.OpResult{}, err
	}
	if op.BaseVersion != nil && *op.BaseVersion < version {
		return model.OpResult{Status: model.OpConflict, ID: op.ID, Version: version,
			Message: "the folder was changed elsewhere; the edit wins"}, nil
	}
	if _, err := deleteFolderTx(ctx, x, ownerID, op.ID, false); err != nil {
		return model.OpResult{}, err
	}
	return model.OpResult{Status: model.OpApplied, ID: op.ID, Version: version + 1}, nil
}

// resolveFolderTx checks that a folder is live and returns its ID. "" and
// "inbox" mean the Inbox.
func resolveFolderTx(ctx context.Context, x execer, ownerID string, folder *string) (string, error) {
	var id string
	var err error
	if folder == nil || *folder == "" || *folder == "inbox" {
		err = x.QueryRowContext(ctx,
			`SELECT id FROM folders WHERE owner_id = ? AND system_kind = 'inbox' AND deleted_at IS NULL LIMIT 1`,
			ownerID).Scan(&id)
	} else {
		err = x.QueryRowContext(ctx,
			`SELECT id FROM folders WHERE id = ? AND owner_id = ? AND deleted_at IS NULL`,
			*folder, ownerID).Scan(&id)
	}
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrNotFound
	}
	return id, err
}

func opCreateBookmark(ctx context.Context, x execer, ownerID, deviceID string, op model.SyncOp, created map[string]string) (model.OpResult, error) {
	if op.URL == nil || !model.ValidHTTPURL(strings.TrimSpace(*op.URL)) {
		return model.OpResult{}, rule(RuleInvalid, "a valid http or https url is required")
	}
	rawURL := strings.TrimSpace(*op.URL)
	normalized := model.NormalizeURL(rawURL)

	var existing string
	err := x.QueryRowContext(ctx,
		`SELECT id FROM bookmarks WHERE owner_id = ? AND normalized_url = ? AND deleted_at IS NULL`,
		ownerID, normalized).Scan(&existing)
	if err == nil {
		result, err := bookmarkResult(ctx, x, ownerID, existing)
		result.Status = model.OpMerged
		return result, err
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return model.OpResult{}, err
	}

	folderRef, err := resolveRef(op.FolderID, op.FolderRef, created)
	if err != nil {
		return model.OpResult{}, err
	}
	folderID, err := resolveFolderTx(ctx, x, ownerID, folderRef)
	if err != nil {
		return model.OpResult{}, err
	}

	title := ""
	if op.Title != nil {
		title = strings.TrimSpace(*op.Title)
	}
	if title == "" {
		title = model.TitleFromURL(rawURL)
	}
	if len(title) > maxBookmarkTitle {
		title = title[:maxBookmarkTitle]
	}

	var position int
	if op.Position != nil && *op.Position >= 0 {
		position = *op.Position
	} else if position, err = nextPosition(ctx, x, ownerID, &folderID); err != nil {
		return model.OpResult{}, err
	}

	id := newID()
	now := model.Now()
	if _, err := x.ExecContext(ctx, `
		INSERT INTO bookmarks
			(id, owner_id, folder_id, title, url, normalized_url, position, version, created_at, updated_at, source_device_id)
		VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
		id, ownerID, folderID, title, rawURL, normalized, position, now, now, deviceID); err != nil {
		return model.OpResult{}, err
	}
	if err := recordChange(ctx, x, ownerID, "bookmark", id, "upsert", 1, now); err != nil {
		return model.OpResult{}, err
	}
	result, err := bookmarkResult(ctx, x, ownerID, id)
	result.Created = true
	return result, err
}

func opUpdateBookmark(ctx context.Context, x execer, ownerID string, op model.SyncOp, created map[string]string) (model.OpResult, error) {
	var title, rawURL, normalized, folderID string
	var position, version int
	err := x.QueryRowContext(ctx, `
		SELECT title, url, normalized_url, folder_id, position, version FROM bookmarks
		WHERE id = ? AND owner_id = ? AND deleted_at IS NULL`, op.ID, ownerID).
		Scan(&title, &rawURL, &normalized, &folderID, &position, &version)
	if errors.Is(err, sql.ErrNoRows) {
		return model.OpResult{}, ErrNotFound
	}
	if err != nil {
		return model.OpResult{}, err
	}

	newURL, newNormalized := rawURL, normalized
	if op.URL != nil {
		candidate := strings.TrimSpace(*op.URL)
		if !model.ValidHTTPURL(candidate) {
			return model.OpResult{}, rule(RuleInvalid, "a valid http or https url is required")
		}
		newURL, newNormalized = candidate, model.NormalizeURL(candidate)
		if newNormalized != normalized {
			var other string
			err := x.QueryRowContext(ctx, `
				SELECT id FROM bookmarks
				WHERE owner_id = ? AND normalized_url = ? AND deleted_at IS NULL AND id <> ?`,
				ownerID, newNormalized, op.ID).Scan(&other)
			if err == nil {
				return model.OpResult{}, rule(RuleConflict, "another bookmark already uses this url")
			}
			if !errors.Is(err, sql.ErrNoRows) {
				return model.OpResult{}, err
			}
		}
	}
	newTitle := title
	if op.Title != nil {
		newTitle = strings.TrimSpace(*op.Title)
		if newTitle == "" {
			newTitle = model.TitleFromURL(newURL)
		}
		if len(newTitle) > maxBookmarkTitle {
			newTitle = newTitle[:maxBookmarkTitle]
		}
	}
	newFolder := folderID
	if op.FolderID != nil || op.FolderRef != "" {
		ref, err := resolveRef(op.FolderID, op.FolderRef, created)
		if err != nil {
			return model.OpResult{}, err
		}
		if newFolder, err = resolveFolderTx(ctx, x, ownerID, ref); err != nil {
			return model.OpResult{}, err
		}
	}
	newPosition := position
	switch {
	case op.Position != nil && *op.Position >= 0:
		newPosition = *op.Position
	case newFolder != folderID:
		if newPosition, err = nextPosition(ctx, x, ownerID, &newFolder); err != nil {
			return model.OpResult{}, err
		}
	}

	edited := newTitle != title || newURL != rawURL || newFolder != folderID
	if !edited && newPosition == position {
		result, err := bookmarkResult(ctx, x, ownerID, op.ID)
		return result, err
	}

	now := model.Now()
	nextVersion := version
	if edited {
		nextVersion++
	}
	query := `UPDATE bookmarks SET title = ?, url = ?, normalized_url = ?, folder_id = ?, position = ?, version = ?`
	args := []any{newTitle, newURL, newNormalized, newFolder, newPosition, nextVersion}
	if edited {
		// A pure reorder leaves updated_at alone so it does not reshuffle "newest first".
		query += `, updated_at = ?`
		args = append(args, now)
	}
	query += ` WHERE id = ? AND owner_id = ?`
	args = append(args, op.ID, ownerID)
	if _, err := x.ExecContext(ctx, query, args...); err != nil {
		return model.OpResult{}, err
	}
	if err := recordChange(ctx, x, ownerID, "bookmark", op.ID, "upsert", nextVersion, now); err != nil {
		return model.OpResult{}, err
	}
	result, err := bookmarkResult(ctx, x, ownerID, op.ID)
	result.Stale = op.BaseVersion != nil && *op.BaseVersion < version
	return result, err
}

func opDeleteBookmark(ctx context.Context, x execer, ownerID string, op model.SyncOp) (model.OpResult, error) {
	version, err := itemVersion(ctx, x, "bookmarks", ownerID, op.ID)
	if err != nil {
		return model.OpResult{}, err
	}
	if op.BaseVersion != nil && *op.BaseVersion < version {
		return model.OpResult{Status: model.OpConflict, ID: op.ID, Version: version,
			Message: "the bookmark was changed elsewhere; the edit wins"}, nil
	}
	next, err := softDeleteBookmark(ctx, x, ownerID, op.ID, model.Now())
	if err != nil {
		return model.OpResult{}, err
	}
	return model.OpResult{Status: model.OpApplied, ID: op.ID, Version: next}, nil
}

// opReorder numbers the listed children 0..n-1 in the folder named by ParentID
// (the top level when empty). Items that are not children of that folder are
// skipped. Positions are not edits, so versions stay put.
func opReorder(ctx context.Context, x execer, ownerID string, op model.SyncOp, created map[string]string) (model.OpResult, error) {
	parent, err := resolveRef(op.ParentID, op.ParentRef, created)
	if err != nil {
		return model.OpResult{}, err
	}
	if parent != nil {
		if _, err := itemVersion(ctx, x, "folders", ownerID, *parent); err != nil {
			return model.OpResult{}, err
		}
	}
	if len(op.Children) > 5000 {
		return model.OpResult{}, rule(RuleInvalid, "too many children")
	}

	changed := 0
	now := model.Now()
	for index, child := range op.Children {
		switch child.Type {
		case "folder":
			var position, version int
			var parentID sql.NullString
			err := x.QueryRowContext(ctx,
				`SELECT parent_id, position, version FROM folders WHERE id = ? AND owner_id = ? AND deleted_at IS NULL`,
				child.ID, ownerID).Scan(&parentID, &position, &version)
			if errors.Is(err, sql.ErrNoRows) {
				continue
			}
			if err != nil {
				return model.OpResult{}, err
			}
			if (parent == nil) == parentID.Valid || (parent != nil && parentID.String != *parent) {
				continue
			}
			if position == index {
				continue
			}
			if _, err := x.ExecContext(ctx, `UPDATE folders SET position = ? WHERE id = ? AND owner_id = ?`,
				index, child.ID, ownerID); err != nil {
				return model.OpResult{}, err
			}
			if err := recordChange(ctx, x, ownerID, "folder", child.ID, "upsert", version, now); err != nil {
				return model.OpResult{}, err
			}
			changed++
		case "bookmark":
			if parent == nil {
				continue // bookmarks always live in a folder
			}
			var folderID string
			var position, version int
			err := x.QueryRowContext(ctx,
				`SELECT folder_id, position, version FROM bookmarks WHERE id = ? AND owner_id = ? AND deleted_at IS NULL`,
				child.ID, ownerID).Scan(&folderID, &position, &version)
			if errors.Is(err, sql.ErrNoRows) {
				continue
			}
			if err != nil {
				return model.OpResult{}, err
			}
			if folderID != *parent || position == index {
				continue
			}
			if _, err := x.ExecContext(ctx, `UPDATE bookmarks SET position = ? WHERE id = ? AND owner_id = ?`,
				index, child.ID, ownerID); err != nil {
				return model.OpResult{}, err
			}
			if err := recordChange(ctx, x, ownerID, "bookmark", child.ID, "upsert", version, now); err != nil {
				return model.OpResult{}, err
			}
			changed++
		default:
			return model.OpResult{}, rule(RuleInvalid, "child type must be folder or bookmark")
		}
	}
	return model.OpResult{Status: model.OpApplied, Moved: changed}, nil
}
