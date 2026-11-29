package store

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"

	"github.com/astralsync/astralsync/server/internal/model"
)

// TombstoneRetention is how long deleted items and their change-log entries are
// kept. A device that was offline for longer must resync from a snapshot.
const TombstoneRetention = 90 * 24 * time.Hour

// MaxChangePage caps how many log entries one request returns.
const MaxChangePage = 500

// ErrCursorExpired means the requested cursor predates the retained change log.
var ErrCursorExpired = errors.New("cursor expired")

// Change is one entry of the change feed, resolved to the entity's current
// state: an upsert carries the live entity, a delete carries only its identity
// and the version it was deleted at.
type Change struct {
	Cursor     int64           `json:"cursor"`
	EntityType string          `json:"entityType"`
	EntityID   string          `json:"entityId"`
	Operation  string          `json:"operation"`
	Version    int             `json:"version"`
	Folder     *model.Folder   `json:"folder,omitempty"`
	Bookmark   *model.Bookmark `json:"bookmark,omitempty"`
}

// ChangePage is one page of the feed. Cursor is where the next request starts.
type ChangePage struct {
	Changes []Change `json:"changes"`
	Cursor  int64    `json:"cursor"`
	HasMore bool     `json:"hasMore"`
}

type logEntry struct {
	cursor     int64
	entityType string
	entityID   string
}

// Changes returns the log entries after `since`, oldest first. Several entries
// for one entity in the same page collapse into one, resolved to the entity's
// current state, so a page never replays history that is already stale.
func (s *Store) Changes(ctx context.Context, ownerID string, since int64, limit int) (ChangePage, error) {
	if limit <= 0 || limit > MaxChangePage {
		limit = MaxChangePage
	}
	if since < 0 {
		since = 0
	}

	var purged int64
	err := s.db.QueryRowContext(ctx,
		`SELECT purged_through FROM sync_meta WHERE owner_id = ?`, ownerID).Scan(&purged)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return ChangePage{}, err
	}
	if since < purged {
		return ChangePage{}, ErrCursorExpired
	}

	rows, err := s.db.QueryContext(ctx, `
		SELECT cursor, entity_type, entity_id FROM sync_changes
		WHERE owner_id = ? AND cursor > ?
		ORDER BY cursor LIMIT ?`, ownerID, since, limit+1)
	if err != nil {
		return ChangePage{}, err
	}
	var entries []logEntry
	for rows.Next() {
		var e logEntry
		if err := rows.Scan(&e.cursor, &e.entityType, &e.entityID); err != nil {
			rows.Close()
			return ChangePage{}, err
		}
		entries = append(entries, e)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return ChangePage{}, err
	}
	rows.Close()

	page := ChangePage{Changes: []Change{}, Cursor: since}
	if len(entries) > limit {
		page.HasMore = true
		entries = entries[:limit]
	}
	if len(entries) == 0 {
		return page, nil
	}
	page.Cursor = entries[len(entries)-1].cursor

	// Keep only the last entry per entity, in log order.
	last := map[string]int{}
	for i, e := range entries {
		last[e.entityType+"/"+e.entityID] = i
	}
	for i, e := range entries {
		if last[e.entityType+"/"+e.entityID] != i {
			continue
		}
		change, err := s.resolveChange(ctx, ownerID, e)
		if err != nil {
			return ChangePage{}, err
		}
		page.Changes = append(page.Changes, change)
	}
	return page, nil
}

func (s *Store) resolveChange(ctx context.Context, ownerID string, e logEntry) (Change, error) {
	change := Change{Cursor: e.cursor, EntityType: e.entityType, EntityID: e.entityID, Operation: "delete"}

	table := "bookmarks"
	if e.entityType == "folder" {
		table = "folders"
	}
	var deletedAt sql.NullString
	var version int
	err := s.db.QueryRowContext(ctx,
		`SELECT deleted_at, version FROM `+table+` WHERE id = ? AND owner_id = ?`,
		e.entityID, ownerID).Scan(&deletedAt, &version)
	if errors.Is(err, sql.ErrNoRows) {
		return change, nil // purged: only the tombstone is left to report
	}
	if err != nil {
		return Change{}, err
	}
	change.Version = version
	if deletedAt.Valid {
		return change, nil
	}

	change.Operation = "upsert"
	if e.entityType == "folder" {
		folder, err := s.GetFolder(ctx, ownerID, e.entityID)
		if err != nil {
			return Change{}, err
		}
		change.Folder = &folder
		return change, nil
	}
	bookmark, err := s.GetBookmark(ctx, ownerID, e.entityID)
	if err != nil {
		return Change{}, err
	}
	change.Bookmark = &bookmark
	return change, nil
}

// PurgeResult counts what a retention run removed.
type PurgeResult struct {
	ChangeEntries int64
	Bookmarks     int64
	Folders       int64
	OpResults     int64
	// History counts visits deleted because they are older than the owner's history retention.
	History int64
	// BookmarkIDs are the purged bookmarks, so their cached images can go too.
	BookmarkIDs []string
}

// PurgeExpired removes change-log entries and tombstones older than the
// retention window. It records how far each owner's log was purged, so a device
// holding an older cursor is told to resync. Running it again is harmless.
func (s *Store) PurgeExpired(ctx context.Context, now time.Time, retention time.Duration) (PurgeResult, error) {
	cutoff := now.Add(-retention).UTC().Format(time.RFC3339)

	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return PurgeResult{}, err
	}
	defer func() { _ = tx.Rollback() }()

	var result PurgeResult
	if _, err := tx.ExecContext(ctx, `
		INSERT INTO sync_meta (owner_id, purged_through)
		SELECT owner_id, MAX(cursor) FROM sync_changes WHERE created_at < ? GROUP BY owner_id
		ON CONFLICT(owner_id) DO UPDATE SET purged_through = MAX(purged_through, excluded.purged_through)`,
		cutoff); err != nil {
		return PurgeResult{}, err
	}
	res, err := tx.ExecContext(ctx, `DELETE FROM sync_changes WHERE created_at < ?`, cutoff)
	if err != nil {
		return PurgeResult{}, err
	}
	result.ChangeEntries, _ = res.RowsAffected()

	rows, err := tx.QueryContext(ctx,
		`SELECT id FROM bookmarks WHERE deleted_at IS NOT NULL AND deleted_at < ?`, cutoff)
	if err != nil {
		return PurgeResult{}, err
	}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			return PurgeResult{}, err
		}
		result.BookmarkIDs = append(result.BookmarkIDs, id)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return PurgeResult{}, err
	}
	rows.Close()
	res, err = tx.ExecContext(ctx,
		`DELETE FROM bookmarks WHERE deleted_at IS NOT NULL AND deleted_at < ?`, cutoff)
	if err != nil {
		return PurgeResult{}, err
	}
	result.Bookmarks, _ = res.RowsAffected()

	res, err = tx.ExecContext(ctx, `
		DELETE FROM folders
		WHERE deleted_at IS NOT NULL AND deleted_at < ?
		  AND NOT EXISTS (SELECT 1 FROM bookmarks b WHERE b.folder_id = folders.id)`, cutoff)
	if err != nil {
		return PurgeResult{}, err
	}
	result.Folders, _ = res.RowsAffected()

	res, err = tx.ExecContext(ctx, `DELETE FROM sync_ops WHERE created_at < ?`,
		now.Add(-OpResultRetention).UTC().Format(time.RFC3339))
	if err != nil {
		return PurgeResult{}, err
	}
	result.OpResults, _ = res.RowsAffected()

	if err := tx.Commit(); err != nil {
		return PurgeResult{}, err
	}
	return result, nil
}

// ListDeletedBookmarks returns soft-deleted bookmarks, most recently deleted first.
func (s *Store) ListDeletedBookmarks(ctx context.Context, ownerID string, limit int) ([]model.DeletedBookmark, error) {
	if limit <= 0 || limit > 500 {
		limit = 500
	}
	rows, err := s.db.QueryContext(ctx, `
		SELECT b.id, b.title, b.url, b.deleted_at, f.name, f.deleted_at IS NULL
		FROM bookmarks b JOIN folders f ON f.id = b.folder_id
		WHERE b.owner_id = ? AND b.deleted_at IS NOT NULL
		ORDER BY b.deleted_at DESC, b.id
		LIMIT ?`, ownerID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []model.DeletedBookmark{}
	for rows.Next() {
		var d model.DeletedBookmark
		if err := rows.Scan(&d.ID, &d.Title, &d.URL, &d.DeletedAt, &d.FolderName, &d.FolderExists); err != nil {
			return nil, err
		}
		out = append(out, d)
	}
	return out, rows.Err()
}

// PurgeDeletedBookmarks removes soft-deleted bookmarks for good: the ones in ids, or all of the
// owner's when ids is empty. Live bookmarks are never touched. It returns the removed ids so their
// cached images can go too. A browser that has not synced yet still learns of the deletion: a
// bookmark that is gone from the table is reported as a delete (see resolveChange).
func (s *Store) PurgeDeletedBookmarks(ctx context.Context, ownerID string, ids []string) ([]string, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	query := `SELECT id FROM bookmarks WHERE owner_id = ? AND deleted_at IS NOT NULL`
	args := []any{ownerID}
	if len(ids) > 0 {
		marks := strings.TrimSuffix(strings.Repeat("?,", len(ids)), ",")
		query += ` AND id IN (` + marks + `)`
		for _, id := range ids {
			args = append(args, id)
		}
	}
	rows, err := tx.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	removed := []string{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			return nil, err
		}
		removed = append(removed, id)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return nil, err
	}
	rows.Close()
	for _, id := range removed {
		if _, err := tx.ExecContext(ctx,
			`DELETE FROM bookmarks WHERE id = ? AND owner_id = ? AND deleted_at IS NOT NULL`, id, ownerID); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return removed, nil
}

// RestoreBookmark brings a deleted bookmark back, into its old folder when that
// still exists and into Stash otherwise. It refuses when the same URL is live
// again, because two live bookmarks cannot share a URL.
func (s *Store) RestoreBookmark(ctx context.Context, ownerID, id string) (model.Bookmark, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return model.Bookmark{}, err
	}
	defer func() { _ = tx.Rollback() }()

	var folderID, normalized string
	var version int
	err = tx.QueryRowContext(ctx, `
		SELECT folder_id, normalized_url, version FROM bookmarks
		WHERE id = ? AND owner_id = ? AND deleted_at IS NOT NULL`, id, ownerID).
		Scan(&folderID, &normalized, &version)
	if errors.Is(err, sql.ErrNoRows) {
		return model.Bookmark{}, ErrNotFound
	}
	if err != nil {
		return model.Bookmark{}, err
	}

	var liveID string
	err = tx.QueryRowContext(ctx,
		`SELECT id FROM bookmarks WHERE owner_id = ? AND normalized_url = ? AND deleted_at IS NULL`,
		ownerID, normalized).Scan(&liveID)
	if err == nil {
		return model.Bookmark{}, rule(RuleConflict, "This link is already in your library.")
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return model.Bookmark{}, err
	}

	var target string
	err = tx.QueryRowContext(ctx,
		`SELECT id FROM folders WHERE id = ? AND owner_id = ? AND deleted_at IS NULL`,
		folderID, ownerID).Scan(&target)
	if errors.Is(err, sql.ErrNoRows) {
		err = tx.QueryRowContext(ctx,
			`SELECT id FROM folders WHERE owner_id = ? AND system_kind = 'stash' AND deleted_at IS NULL LIMIT 1`,
			ownerID).Scan(&target)
	}
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return model.Bookmark{}, ErrNotFound
		}
		return model.Bookmark{}, err
	}

	position, err := nextPosition(ctx, tx, ownerID, &target)
	if err != nil {
		return model.Bookmark{}, err
	}
	now := model.Now()
	version++
	if _, err := tx.ExecContext(ctx, `
		UPDATE bookmarks
		SET deleted_at = NULL, folder_id = ?, position = ?, updated_at = ?, version = ?
		WHERE id = ? AND owner_id = ?`, target, position, now, version, id, ownerID); err != nil {
		return model.Bookmark{}, err
	}
	if err := recordChange(ctx, tx, ownerID, "bookmark", id, "upsert", version, now); err != nil {
		return model.Bookmark{}, err
	}
	if err := tx.Commit(); err != nil {
		return model.Bookmark{}, err
	}
	return s.GetBookmark(ctx, ownerID, id)
}
