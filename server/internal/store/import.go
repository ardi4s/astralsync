package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/astralsync/astralsync/server/internal/model"
	"github.com/astralsync/astralsync/server/internal/transfer"
)

// ImportResult is what ApplyImport created.
type ImportResult struct {
	ID           string `json:"id"`
	RootFolderID string `json:"rootFolderId"`
	Folders      int    `json:"folders"`
	Bookmarks    int    `json:"bookmarks"`
	// Duplicates are addresses that entered the vault between the preview and
	// the apply; they were skipped.
	Duplicates int `json:"duplicates"`
}

// UndoResult is what UndoImport removed.
type UndoResult struct {
	Bookmarks int `json:"bookmarks"`
	Folders   int `json:"folders"`
	// BookmarkIDs lets the caller drop the cached images of the removed bookmarks.
	BookmarkIDs []string `json:"-"`
}

// ExistingNormalizedURLs returns the normalised address of every live bookmark.
func (s *Store) ExistingNormalizedURLs(ctx context.Context, ownerID string) (map[string]bool, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT normalized_url FROM bookmarks WHERE owner_id = ? AND deleted_at IS NULL`, ownerID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]bool{}
	for rows.Next() {
		var u string
		if err := rows.Scan(&u); err != nil {
			return nil, err
		}
		out[u] = true
	}
	return out, rows.Err()
}

// ImportDepthBudget is how many folder levels a source tree may use under the
// import folder inside parentID (nil for the top level).
func (s *Store) ImportDepthBudget(ctx context.Context, ownerID string, parentID *string) (int, error) {
	tree, err := loadFolderTree(ctx, s.db, ownerID)
	if err != nil {
		return 0, err
	}
	depth := 0
	if parentID != nil {
		if tree[*parentID] == nil {
			return 0, ErrNotFound
		}
		depth = tree.depth(*parentID)
	}
	budget := MaxFolderDepth - depth - 1
	if budget < 0 {
		budget = 0
	}
	return budget, nil
}

func pathLower(path []string) string {
	return strings.ToLower(strings.Join(path, "\x00"))
}

// ApplyImport writes a plan in one transaction: an import folder named
// rootName under parentID, the source's folders inside it, and the bookmarks.
// Every row is logged in sync_changes, so paired browsers receive it.
func (s *Store) ApplyImport(ctx context.Context, ownerID string, plan *transfer.Plan, parentID *string, rootName string) (ImportResult, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return ImportResult{}, err
	}
	defer func() { _ = tx.Rollback() }()

	tree, err := loadFolderTree(ctx, tx, ownerID)
	if err != nil {
		return ImportResult{}, err
	}
	rootDepth := 1
	if parentID != nil {
		if tree[*parentID] == nil {
			return ImportResult{}, ErrNotFound
		}
		rootDepth = tree.depth(*parentID) + 1
	}
	deepest := 0
	for _, f := range plan.Folders {
		if len(f) > deepest {
			deepest = len(f)
		}
	}
	if rootDepth+deepest > MaxFolderDepth {
		return ImportResult{}, rule(RuleInvalid, "folders can be nested at most %d levels deep", MaxFolderDepth)
	}

	now := model.Now()
	importID := newID()
	name, err := cleanFolderName(rootName)
	if err != nil {
		return ImportResult{}, err
	}
	name = tree.uniqueName(parentID, name, "")
	rootPos, err := nextPosition(ctx, tx, ownerID, parentID)
	if err != nil {
		return ImportResult{}, err
	}
	rootID := newID()
	if _, err := tx.ExecContext(ctx, `
		INSERT INTO folders (id, owner_id, parent_id, name, system_kind, position, version, import_id)
		VALUES (?, ?, ?, ?, 'custom', ?, 1, ?)`,
		rootID, ownerID, parentArg(parentID), name, rootPos, importID); err != nil {
		return ImportResult{}, err
	}
	if err := recordChange(ctx, tx, ownerID, "folder", rootID, "upsert", 1, now); err != nil {
		return ImportResult{}, err
	}

	// Source folders, parents before children. Names that differ only in case
	// share one folder, as the vault treats sibling names case-insensitively.
	byPath := map[string]string{"": rootID}
	siblings := map[string]int{}
	created := 1
	for _, path := range plan.Folders {
		key := pathLower(path)
		if _, ok := byPath[key]; ok {
			continue
		}
		parentKey := pathLower(path[:len(path)-1])
		parent, ok := byPath[parentKey]
		if !ok {
			parent = rootID
		}
		id := newID()
		pos := siblings[parent]
		siblings[parent]++
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO folders (id, owner_id, parent_id, name, system_kind, position, version, import_id)
			VALUES (?, ?, ?, ?, 'custom', ?, 1, ?)`,
			id, ownerID, parent, path[len(path)-1], pos, importID); err != nil {
			return ImportResult{}, err
		}
		if err := recordChange(ctx, tx, ownerID, "folder", id, "upsert", 1, now); err != nil {
			return ImportResult{}, err
		}
		byPath[key] = id
		created++
	}

	result := ImportResult{ID: importID, RootFolderID: rootID, Folders: created}
	positions := map[string]int{}
	for _, item := range plan.Items {
		folder, ok := byPath[pathLower(item.Path)]
		if !ok {
			folder = rootID
		}
		id := newID()
		added := item.AddedAt.UTC().Format(time.RFC3339)
		res, err := tx.ExecContext(ctx, `
			INSERT OR IGNORE INTO bookmarks
				(id, owner_id, folder_id, title, url, normalized_url, description, position, version,
				 created_at, updated_at, source_device_id, import_id)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, '', ?)`,
			id, ownerID, folder, item.Title, item.URL, model.NormalizeURL(item.URL), item.Note,
			positions[folder], added, now, importID)
		if err != nil {
			return ImportResult{}, err
		}
		if n, _ := res.RowsAffected(); n == 0 {
			result.Duplicates++
			continue
		}
		positions[folder]++
		result.Bookmarks++
		for _, tag := range item.Tags {
			if _, err := tx.ExecContext(ctx,
				`INSERT OR IGNORE INTO bookmark_tags (bookmark_id, owner_id, name, source) VALUES (?, ?, ?, 'import')`,
				id, ownerID, tag); err != nil {
				return ImportResult{}, err
			}
		}
		if err := recordChange(ctx, tx, ownerID, "bookmark", id, "upsert", 1, now); err != nil {
			return ImportResult{}, err
		}
	}

	if _, err := tx.ExecContext(ctx, `
		INSERT INTO imports (id, owner_id, format, root_folder_id, folders, bookmarks, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?)`,
		importID, ownerID, plan.Format, rootID, result.Folders, result.Bookmarks, now); err != nil {
		return ImportResult{}, err
	}
	if err := tx.Commit(); err != nil {
		return ImportResult{}, err
	}
	return result, nil
}

// UndoImport moves the bookmarks an import created to Recently deleted and
// removes the folders it created that are now empty. Folders that still hold
// something the owner added or moved there are kept. It runs once per import.
func (s *Store) UndoImport(ctx context.Context, ownerID, importID string) (UndoResult, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return UndoResult{}, err
	}
	defer func() { _ = tx.Rollback() }()

	var undoneAt string
	err = tx.QueryRowContext(ctx,
		`SELECT undone_at FROM imports WHERE id = ? AND owner_id = ?`, importID, ownerID).Scan(&undoneAt)
	if errors.Is(err, sql.ErrNoRows) {
		return UndoResult{}, ErrNotFound
	}
	if err != nil {
		return UndoResult{}, err
	}
	if undoneAt != "" {
		return UndoResult{}, ErrConflict
	}

	now := model.Now()
	var result UndoResult
	rows, err := tx.QueryContext(ctx,
		`SELECT id FROM bookmarks WHERE owner_id = ? AND import_id = ? AND deleted_at IS NULL`, ownerID, importID)
	if err != nil {
		return UndoResult{}, err
	}
	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			return UndoResult{}, err
		}
		ids = append(ids, id)
	}
	if err := rows.Close(); err != nil {
		return UndoResult{}, err
	}
	for _, id := range ids {
		if _, err := softDeleteBookmark(ctx, tx, ownerID, id, now); err != nil {
			return UndoResult{}, fmt.Errorf("undo import: %w", err)
		}
		result.Bookmarks++
		result.BookmarkIDs = append(result.BookmarkIDs, id)
	}

	// Deepest folders first, so a parent is empty once its children are gone.
	folderTree, err := loadFolderTree(ctx, tx, ownerID)
	if err != nil {
		return UndoResult{}, err
	}
	frows, err := tx.QueryContext(ctx,
		`SELECT id FROM folders WHERE owner_id = ? AND import_id = ? AND deleted_at IS NULL`, ownerID, importID)
	if err != nil {
		return UndoResult{}, err
	}
	var folderIDs []string
	for frows.Next() {
		var id string
		if err := frows.Scan(&id); err != nil {
			frows.Close()
			return UndoResult{}, err
		}
		folderIDs = append(folderIDs, id)
	}
	if err := frows.Close(); err != nil {
		return UndoResult{}, err
	}
	sortByDepthDesc(folderIDs, folderTree)
	for _, id := range folderIDs {
		node := folderTree[id]
		if node == nil {
			continue
		}
		var live int
		if err := tx.QueryRowContext(ctx, `
			SELECT (SELECT COUNT(*) FROM bookmarks WHERE folder_id = ? AND deleted_at IS NULL)
			     + (SELECT COUNT(*) FROM folders WHERE parent_id = ? AND deleted_at IS NULL)`, id, id).Scan(&live); err != nil {
			return UndoResult{}, err
		}
		if live > 0 {
			continue
		}
		if _, err := deleteFolderTx(ctx, tx, ownerID, id, false); err != nil {
			return UndoResult{}, err
		}
		result.Folders++
	}

	if _, err := tx.ExecContext(ctx, `UPDATE imports SET undone_at = ? WHERE id = ?`, now, importID); err != nil {
		return UndoResult{}, err
	}
	if err := tx.Commit(); err != nil {
		return UndoResult{}, err
	}
	return result, nil
}

func sortByDepthDesc(ids []string, tree folderTree) {
	depth := make(map[string]int, len(ids))
	for _, id := range ids {
		depth[id] = tree.depth(id)
	}
	sort.SliceStable(ids, func(a, b int) bool { return depth[ids[a]] > depth[ids[b]] })
}
