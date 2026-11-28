package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/astralsync/astralsync/server/internal/model"
)

// MaxFolderDepth is the deepest nesting allowed, counting a top-level folder as 1.
const MaxFolderDepth = 8

const maxFolderNameLength = 200

// RuleKind classifies a rejected change so the API layer can pick a status.
type RuleKind int

const (
	// RuleInvalid is a malformed or impossible request (empty name, a loop).
	RuleInvalid RuleKind = iota + 1
	// RuleConflict clashes with existing data (a duplicate sibling name).
	RuleConflict
	// RuleForbidden touches something that is protected (a system folder).
	RuleForbidden
)

// RuleError is returned when a change breaks a data rule. The message is safe
// to show to the client.
type RuleError struct {
	Kind    RuleKind
	Message string
}

func (e *RuleError) Error() string { return e.Message }

func rule(kind RuleKind, format string, args ...any) error {
	return &RuleError{Kind: kind, Message: fmt.Sprintf(format, args...)}
}

// execer is satisfied by both *sql.DB and *sql.Tx.
type execer interface {
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
	QueryContext(ctx context.Context, query string, args ...any) (*sql.Rows, error)
	QueryRowContext(ctx context.Context, query string, args ...any) *sql.Row
}

// recordChange appends one entry to the owner's change feed. Call it inside the
// same transaction as the data change.
func recordChange(ctx context.Context, x execer, ownerID, entityType, entityID, operation string, version int, at string) error {
	_, err := x.ExecContext(ctx, `
		INSERT INTO sync_changes (owner_id, entity_type, entity_id, operation, version, created_at)
		VALUES (?, ?, ?, ?, ?, ?)`, ownerID, entityType, entityID, operation, version, at)
	return err
}

// FolderPatch lists the fields PATCH may change. A nil field is left alone.
// ParentID "" moves the folder to the top level.
type FolderPatch struct {
	Name     *string
	ParentID *string
	Position *int
}

type folderNode struct {
	id       string
	parent   *string
	name     string
	kind     string
	position int
	version  int
	children []string
}

func (n *folderNode) isSystem() bool { return n.kind != "custom" }

type folderTree map[string]*folderNode

func loadFolderTree(ctx context.Context, x execer, ownerID string) (folderTree, error) {
	rows, err := x.QueryContext(ctx, `
		SELECT id, parent_id, name, system_kind, position, version
		FROM folders WHERE owner_id = ? AND deleted_at IS NULL
		ORDER BY position, name`, ownerID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	tree := folderTree{}
	var order []string
	for rows.Next() {
		var n folderNode
		var parent sql.NullString
		if err := rows.Scan(&n.id, &parent, &n.name, &n.kind, &n.position, &n.version); err != nil {
			return nil, err
		}
		if parent.Valid {
			p := parent.String
			n.parent = &p
		}
		tree[n.id] = &n
		order = append(order, n.id)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	for _, id := range order {
		n := tree[id]
		if n.parent != nil {
			if p, ok := tree[*n.parent]; ok {
				p.children = append(p.children, id)
			}
		}
	}
	return tree, nil
}

// depth is 1 for a top-level folder.
func (t folderTree) depth(id string) int {
	depth := 0
	for cur := t[id]; cur != nil && depth <= MaxFolderDepth+len(t); depth++ {
		if cur.parent == nil {
			return depth + 1
		}
		cur = t[*cur.parent]
	}
	return depth + 1
}

// height is 1 for a folder without subfolders.
func (t folderTree) height(id string) int {
	n := t[id]
	if n == nil {
		return 0
	}
	best := 0
	for _, child := range n.children {
		if h := t.height(child); h > best {
			best = h
		}
	}
	return best + 1
}

// isInside reports whether id is candidate or lies below it.
func (t folderTree) isInside(id, candidate string) bool {
	for cur := t[id]; cur != nil; {
		if cur.id == candidate {
			return true
		}
		if cur.parent == nil {
			return false
		}
		cur = t[*cur.parent]
	}
	return false
}

func (t folderTree) subtree(id string) []string {
	var out []string
	var walk func(string)
	walk = func(cur string) {
		out = append(out, cur)
		if n := t[cur]; n != nil {
			for _, child := range n.children {
				walk(child)
			}
		}
	}
	walk(id)
	return out
}

// siblingNameTaken reports whether a live folder under parent already has name
// (case-insensitive), ignoring the folder `except`.
func (t folderTree) siblingNameTaken(parent *string, name, except string) bool {
	for _, n := range t {
		if n.id == except {
			continue
		}
		if (n.parent == nil) != (parent == nil) {
			continue
		}
		if n.parent != nil && *n.parent != *parent {
			continue
		}
		if strings.EqualFold(n.name, name) {
			return true
		}
	}
	return false
}

func (t folderTree) uniqueName(parent *string, name, except string) string {
	candidate := name
	for i := 2; t.siblingNameTaken(parent, candidate, except); i++ {
		candidate = fmt.Sprintf("%s (%d)", name, i)
	}
	return candidate
}

func cleanFolderName(raw string) (string, error) {
	name := strings.TrimSpace(raw)
	if name == "" {
		return "", rule(RuleInvalid, "name is required")
	}
	if utf8.RuneCountInString(name) > maxFolderNameLength {
		return "", rule(RuleInvalid, "name is too long")
	}
	for _, r := range name {
		if unicode.IsControl(r) {
			return "", rule(RuleInvalid, "name contains control characters")
		}
	}
	return name, nil
}

func parentArg(parent *string) any {
	if parent == nil {
		return nil
	}
	return *parent
}

// nextPosition is the position after every live sibling, folders and bookmarks
// together, because a browser orders both kinds in one list.
func nextPosition(ctx context.Context, x execer, ownerID string, parent *string) (int, error) {
	var next int
	err := x.QueryRowContext(ctx, `
		SELECT COALESCE(MAX(p), -1) + 1 FROM (
			SELECT position AS p FROM folders
			  WHERE owner_id = ? AND parent_id IS ? AND deleted_at IS NULL
			UNION ALL
			SELECT position FROM bookmarks
			  WHERE owner_id = ? AND folder_id = ? AND deleted_at IS NULL
		)`, ownerID, parentArg(parent), ownerID, parentArg(parent)).Scan(&next)
	return next, err
}

// GetFolder returns one live folder with its bookmark count.
func (s *Store) GetFolder(ctx context.Context, ownerID, id string) (model.Folder, error) {
	return getFolder(ctx, s.db, ownerID, id)
}

// getFolder works inside a transaction too. The pool holds a single connection,
// so code that is inside a transaction must never reach for s.db.
func getFolder(ctx context.Context, x execer, ownerID, id string) (model.Folder, error) {
	var folder model.Folder
	var parent sql.NullString
	err := x.QueryRowContext(ctx, `
		SELECT f.id, f.name, f.parent_id, f.system_kind, f.position, f.version,
		       (SELECT COUNT(*) FROM bookmarks b WHERE b.folder_id = f.id AND b.deleted_at IS NULL)
		FROM folders f
		WHERE f.id = ? AND f.owner_id = ? AND f.deleted_at IS NULL`, id, ownerID).
		Scan(&folder.ID, &folder.Name, &parent, &folder.SystemKind, &folder.Position, &folder.Version, &folder.Count)
	if errors.Is(err, sql.ErrNoRows) {
		return model.Folder{}, ErrNotFound
	}
	if err != nil {
		return model.Folder{}, err
	}
	if parent.Valid {
		folder.ParentID = &parent.String
	}
	return folder, nil
}

// CreateFolder adds a custom folder under parent (nil for the top level).
func (s *Store) CreateFolder(ctx context.Context, ownerID string, parent *string, rawName string, position *int) (model.Folder, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return model.Folder{}, err
	}
	defer func() { _ = tx.Rollback() }()

	id, err := createFolderTx(ctx, tx, ownerID, parent, rawName, position)
	if err != nil {
		return model.Folder{}, err
	}
	if err := tx.Commit(); err != nil {
		return model.Folder{}, err
	}
	return s.GetFolder(ctx, ownerID, id)
}

func createFolderTx(ctx context.Context, x execer, ownerID string, parent *string, rawName string, position *int) (string, error) {
	name, err := cleanFolderName(rawName)
	if err != nil {
		return "", err
	}
	if position != nil && *position < 0 {
		return "", rule(RuleInvalid, "position must not be negative")
	}

	tree, err := loadFolderTree(ctx, x, ownerID)
	if err != nil {
		return "", err
	}
	if parent != nil {
		if tree[*parent] == nil {
			return "", ErrNotFound
		}
		if tree.depth(*parent)+1 > MaxFolderDepth {
			return "", rule(RuleInvalid, "folders can be nested at most %d levels deep", MaxFolderDepth)
		}
	}
	if tree.siblingNameTaken(parent, name, "") {
		return "", rule(RuleConflict, "a folder with this name already exists here")
	}

	pos := 0
	if position != nil {
		pos = *position
	} else if pos, err = nextPosition(ctx, x, ownerID, parent); err != nil {
		return "", err
	}

	id := newID()
	if _, err := x.ExecContext(ctx, `
		INSERT INTO folders (id, owner_id, parent_id, name, system_kind, position, version)
		VALUES (?, ?, ?, ?, 'custom', ?, 1)`, id, ownerID, parentArg(parent), name, pos); err != nil {
		return "", err
	}
	if err := recordChange(ctx, x, ownerID, "folder", id, "upsert", 1, model.Now()); err != nil {
		return "", err
	}
	return id, nil
}

// UpdateFolder renames, moves or repositions a custom folder. A request that
// changes nothing does not bump the version.
func (s *Store) UpdateFolder(ctx context.Context, ownerID, id string, patch FolderPatch) (model.Folder, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return model.Folder{}, err
	}
	defer func() { _ = tx.Rollback() }()

	if _, err := updateFolderTx(ctx, tx, ownerID, id, patch); err != nil {
		return model.Folder{}, err
	}
	folder, err := getFolder(ctx, tx, ownerID, id)
	if err != nil {
		return model.Folder{}, err
	}
	if err := tx.Commit(); err != nil {
		return model.Folder{}, err
	}
	return folder, nil
}

// updateFolderTx applies a patch. A rename or move bumps the version, because
// another device may care that the folder was edited. A change of position
// alone does not: ordering is not an edit, and a reorder must not make a
// delete elsewhere look conflicting. Every change still goes to the feed.
func updateFolderTx(ctx context.Context, x execer, ownerID, id string, patch FolderPatch) (bool, error) {
	if patch.Position != nil && *patch.Position < 0 {
		return false, rule(RuleInvalid, "position must not be negative")
	}

	tree, err := loadFolderTree(ctx, x, ownerID)
	if err != nil {
		return false, err
	}
	node := tree[id]
	if node == nil {
		return false, ErrNotFound
	}

	newName := node.name
	newParent := node.parent
	newPosition := node.position

	if patch.Name != nil {
		cleaned, err := cleanFolderName(*patch.Name)
		if err != nil {
			return false, err
		}
		newName = cleaned
	}
	if patch.ParentID != nil {
		if *patch.ParentID == "" {
			newParent = nil
		} else {
			p := *patch.ParentID
			newParent = &p
		}
	}
	if patch.Position != nil {
		newPosition = *patch.Position
	}

	renamed := newName != node.name
	moved := (newParent == nil) != (node.parent == nil) ||
		(newParent != nil && node.parent != nil && *newParent != *node.parent)
	if (renamed || moved) && node.isSystem() {
		return false, rule(RuleForbidden, "system folders cannot be renamed or moved")
	}
	if moved && newParent != nil {
		if tree[*newParent] == nil {
			return false, ErrNotFound
		}
		if tree.isInside(*newParent, id) {
			return false, rule(RuleInvalid, "a folder cannot be moved into itself or its own subfolder")
		}
		if tree.depth(*newParent)+tree.height(id) > MaxFolderDepth {
			return false, rule(RuleInvalid, "folders can be nested at most %d levels deep", MaxFolderDepth)
		}
	}
	if (renamed || moved) && tree.siblingNameTaken(newParent, newName, id) {
		return false, rule(RuleConflict, "a folder with this name already exists here")
	}

	if !renamed && !moved && newPosition == node.position {
		return false, nil
	}

	version := node.version
	if renamed || moved {
		version++
	}
	if _, err := x.ExecContext(ctx, `
		UPDATE folders SET name = ?, parent_id = ?, position = ?, version = ?
		WHERE id = ? AND owner_id = ?`,
		newName, parentArg(newParent), newPosition, version, id, ownerID); err != nil {
		return false, err
	}
	if err := recordChange(ctx, x, ownerID, "folder", id, "upsert", version, model.Now()); err != nil {
		return false, err
	}
	return true, nil
}

// DeleteFolder soft-deletes a custom folder and returns the IDs of the
// bookmarks it deleted with it, so the caller can drop their cached images.
//
// Without cascade the folder's own bookmarks and subfolders move into Stash
// (renamed on a name clash), so nothing is lost and no bookmark is deleted.
// With cascade the whole subtree is deleted.
func (s *Store) DeleteFolder(ctx context.Context, ownerID, id string, cascade bool) ([]string, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()
	deleted, err := deleteFolderTx(ctx, tx, ownerID, id, cascade)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return deleted, nil
}

func deleteFolderTx(ctx context.Context, x execer, ownerID, id string, cascade bool) ([]string, error) {
	tree, err := loadFolderTree(ctx, x, ownerID)
	if err != nil {
		return nil, err
	}
	node := tree[id]
	if node == nil {
		return nil, ErrNotFound
	}
	if node.isSystem() {
		return nil, rule(RuleForbidden, "system folders cannot be deleted")
	}

	now := model.Now()
	var deleted []string
	if cascade {
		ids := tree.subtree(id)
		for _, folderID := range ids {
			bookmarks, err := liveBookmarksIn(ctx, x, ownerID, folderID)
			if err != nil {
				return nil, err
			}
			for _, ref := range bookmarks {
				if _, err := softDeleteBookmark(ctx, x, ownerID, ref.id, now); err != nil {
					return nil, err
				}
				deleted = append(deleted, ref.id)
			}
		}
		for _, folderID := range ids {
			version := tree[folderID].version + 1
			if _, err := x.ExecContext(ctx,
				`UPDATE folders SET deleted_at = ?, version = ? WHERE id = ? AND owner_id = ?`,
				now, version, folderID, ownerID); err != nil {
				return nil, err
			}
			if err := recordChange(ctx, x, ownerID, "folder", folderID, "delete", version, now); err != nil {
				return nil, err
			}
		}
		return deleted, nil
	}

	var stash string
	if err := x.QueryRowContext(ctx,
		`SELECT id FROM folders WHERE owner_id = ? AND system_kind = 'stash' AND deleted_at IS NULL LIMIT 1`,
		ownerID).Scan(&stash); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	stashParent := stash

	bookmarks, err := liveBookmarksIn(ctx, x, ownerID, id)
	if err != nil {
		return nil, err
	}
	next, err := nextPosition(ctx, x, ownerID, &stashParent)
	if err != nil {
		return nil, err
	}
	for _, ref := range bookmarks {
		if _, err := x.ExecContext(ctx, `
			UPDATE bookmarks SET folder_id = ?, position = ?, updated_at = ?, version = ?
			WHERE id = ? AND owner_id = ?`, stash, next, now, ref.version+1, ref.id, ownerID); err != nil {
			return nil, err
		}
		if err := recordChange(ctx, x, ownerID, "bookmark", ref.id, "upsert", ref.version+1, now); err != nil {
			return nil, err
		}
		next++
	}
	for _, childID := range node.children {
		child := tree[childID]
		name := tree.uniqueName(&stashParent, child.name, child.id)
		version := child.version + 1
		if _, err := x.ExecContext(ctx, `
			UPDATE folders SET parent_id = ?, name = ?, position = ?, version = ?
			WHERE id = ? AND owner_id = ?`, stash, name, next, version, child.id, ownerID); err != nil {
			return nil, err
		}
		if err := recordChange(ctx, x, ownerID, "folder", child.id, "upsert", version, now); err != nil {
			return nil, err
		}
		// Keep the in-memory tree honest for the next sibling's name check.
		child.name = name
		child.parent = &stashParent
		next++
	}

	version := node.version + 1
	if _, err := x.ExecContext(ctx,
		`UPDATE folders SET deleted_at = ?, version = ? WHERE id = ? AND owner_id = ?`,
		now, version, id, ownerID); err != nil {
		return nil, err
	}
	return nil, recordChange(ctx, x, ownerID, "folder", id, "delete", version, now)
}

type bookmarkRef struct {
	id      string
	version int
}

func liveBookmarksIn(ctx context.Context, x execer, ownerID, folderID string) ([]bookmarkRef, error) {
	rows, err := x.QueryContext(ctx, `
		SELECT id, version FROM bookmarks
		WHERE owner_id = ? AND folder_id = ? AND deleted_at IS NULL
		ORDER BY position`, ownerID, folderID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var refs []bookmarkRef
	for rows.Next() {
		var ref bookmarkRef
		if err := rows.Scan(&ref.id, &ref.version); err != nil {
			return nil, err
		}
		refs = append(refs, ref)
	}
	return refs, rows.Err()
}
