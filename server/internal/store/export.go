package store

import (
	"context"
	"sort"
	"time"

	"github.com/astralsync/astralsync/server/internal/transfer"
)

// ExportSet reads the live folders and bookmarks for an export. folderID, when
// not empty, limits it to that folder and everything below it. Deleted items,
// history, tabs and images are never part of it.
func (s *Store) ExportSet(ctx context.Context, ownerID, folderID string) (transfer.ExportSet, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return transfer.ExportSet{}, err
	}
	defer func() { _ = tx.Rollback() }()

	tree, err := loadFolderTree(ctx, tx, ownerID)
	if err != nil {
		return transfer.ExportSet{}, err
	}
	var roots []string
	if folderID != "" {
		if tree[folderID] == nil {
			return transfer.ExportSet{}, ErrNotFound
		}
		roots = []string{folderID}
	} else {
		for id, n := range tree {
			if n.parent == nil {
				roots = append(roots, id)
			}
		}
		sortSiblings(roots, tree)
	}

	var set transfer.ExportSet
	inSet := map[string]bool{}
	var walk func(id, parent string)
	walk = func(id, parent string) {
		n := tree[id]
		set.Folders = append(set.Folders, transfer.ExportFolder{ID: id, ParentID: parent, Name: n.name, Position: n.position})
		inSet[id] = true
		for _, child := range n.children {
			walk(child, id)
		}
	}
	for _, id := range roots {
		walk(id, "")
	}

	tags := map[string][]string{}
	trows, err := tx.QueryContext(ctx,
		`SELECT bookmark_id, name FROM bookmark_tags WHERE owner_id = ? ORDER BY name`, ownerID)
	if err != nil {
		return transfer.ExportSet{}, err
	}
	for trows.Next() {
		var id, name string
		if err := trows.Scan(&id, &name); err != nil {
			trows.Close()
			return transfer.ExportSet{}, err
		}
		tags[id] = append(tags[id], name)
	}
	if err := trows.Close(); err != nil {
		return transfer.ExportSet{}, err
	}

	brows, err := tx.QueryContext(ctx, `
		SELECT id, folder_id, url, title, COALESCE(description, ''), position, created_at
		FROM bookmarks WHERE owner_id = ? AND deleted_at IS NULL
		ORDER BY position, created_at, id`, ownerID)
	if err != nil {
		return transfer.ExportSet{}, err
	}
	defer brows.Close()
	for brows.Next() {
		var id, folder, url, title, desc, created string
		var position int
		if err := brows.Scan(&id, &folder, &url, &title, &desc, &position, &created); err != nil {
			return transfer.ExportSet{}, err
		}
		if !inSet[folder] {
			continue
		}
		at, _ := time.Parse(time.RFC3339, created)
		set.Bookmarks = append(set.Bookmarks, transfer.ExportBookmark{
			FolderID: folder, URL: url, Title: title, Note: desc, Tags: tags[id], Position: position, Created: at,
		})
	}
	return set, brows.Err()
}

func sortSiblings(ids []string, tree folderTree) {
	sort.SliceStable(ids, func(a, b int) bool {
		x, y := tree[ids[a]], tree[ids[b]]
		if x.position != y.position {
			return x.position < y.position
		}
		return x.name < y.name
	})
}
