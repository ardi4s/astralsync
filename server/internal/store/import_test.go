package store

import (
	"context"
	"errors"
	"path/filepath"
	"testing"
	"time"

	"github.com/astralsync/astralsync/server/internal/transfer"
)

func importStore(t *testing.T) (*Store, string) {
	t.Helper()
	ctx := context.Background()
	st, err := Open(filepath.Join(t.TempDir(), "import.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = st.Close() })
	if err := st.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	if err := st.Seed(ctx); err != nil {
		t.Fatal(err)
	}
	owner, err := st.Owner(ctx)
	if err != nil {
		t.Fatal(err)
	}
	return st, owner.ID
}

func samplePlan() *transfer.Plan {
	tree := &transfer.Tree{
		Folders: [][]string{{"Work"}, {"Work", "Docs"}, {"work"}},
		Items: []transfer.Item{
			{URL: "https://import.example/1", Title: "One", Note: "n1", Tags: []string{"a", "b"}, Path: []string{"Work"},
				AddedAt: time.Date(2020, 1, 2, 3, 4, 5, 0, time.UTC)},
			{URL: "https://import.example/2", Title: "Two", Path: []string{"Work", "Docs"}},
			{URL: "https://import.example/3", Title: "Lower", Path: []string{"work"}},
			{URL: "https://import.example/4", Title: "Loose"},
		},
	}
	return tree.Plan("test", transfer.Options{Now: time.Date(2026, 11, 28, 0, 0, 0, 0, time.UTC)})
}

func count(t *testing.T, st *Store, query string, args ...any) int {
	t.Helper()
	var n int
	if err := st.db.QueryRowContext(context.Background(), query, args...).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

func TestApplyImport(t *testing.T) {
	ctx := context.Background()
	st, owner := importStore(t)
	before := count(t, st, `SELECT COUNT(*) FROM sync_changes WHERE owner_id = ?`, owner)

	res, err := st.ApplyImport(ctx, owner, samplePlan(), nil, "Imported 2026-11-28")
	if err != nil {
		t.Fatal(err)
	}
	// Root + Work + Work/Docs; "work" is the same folder as "Work".
	if res.Folders != 3 || res.Bookmarks != 4 || res.Duplicates != 0 {
		t.Fatalf("result = %+v", res)
	}
	changes := count(t, st, `SELECT COUNT(*) FROM sync_changes WHERE owner_id = ?`, owner) - before
	if changes != 3+4 {
		t.Errorf("change feed rows = %d, want 7 (3 folders, 4 bookmarks)", changes)
	}
	if n := count(t, st, `SELECT COUNT(*) FROM bookmark_tags WHERE owner_id = ? AND name IN ('a','b')`, owner); n != 2 {
		t.Errorf("tags = %d", n)
	}
	var created, desc, source string
	if err := st.db.QueryRowContext(ctx,
		`SELECT created_at, description, source_device_id FROM bookmarks WHERE owner_id = ? AND title = 'One'`, owner).
		Scan(&created, &desc, &source); err != nil {
		t.Fatal(err)
	}
	if created != "2020-01-02T03:04:05Z" || desc != "n1" || source != "" {
		t.Errorf("created=%q desc=%q source=%q", created, desc, source)
	}
	// "Loose" sits directly in the import folder.
	if n := count(t, st, `SELECT COUNT(*) FROM bookmarks WHERE folder_id = ? AND title = 'Loose'`, res.RootFolderID); n != 1 {
		t.Errorf("loose bookmark not in the import folder")
	}
	if n := count(t, st, `SELECT COUNT(*) FROM imports WHERE id = ? AND bookmarks = 4`, res.ID); n != 1 {
		t.Errorf("import record missing")
	}

	// A second import with the same name gets its own folder.
	again, err := st.ApplyImport(ctx, owner, &transfer.Plan{Format: "test"}, nil, "Imported 2026-11-28")
	if err != nil {
		t.Fatal(err)
	}
	var name string
	_ = st.db.QueryRowContext(ctx, `SELECT name FROM folders WHERE id = ?`, again.RootFolderID).Scan(&name)
	if name != "Imported 2026-11-28 (2)" {
		t.Errorf("second root = %q", name)
	}
}

func TestApplyImportSkipsAddressesThatArrivedMeanwhile(t *testing.T) {
	ctx := context.Background()
	st, owner := importStore(t)
	stash, _ := st.folderIDByKind(ctx, owner, "stash")
	if _, _, err := st.CreateBookmark(ctx, owner, stash, "mine", "https://import.example/2", "https://import.example/2"); err != nil {
		t.Fatal(err)
	}
	res, err := st.ApplyImport(ctx, owner, samplePlan(), nil, "Imported")
	if err != nil {
		t.Fatal(err)
	}
	if res.Bookmarks != 3 || res.Duplicates != 1 {
		t.Fatalf("result = %+v", res)
	}
}

func TestApplyImportRollsBackOnError(t *testing.T) {
	ctx := context.Background()
	st, owner := importStore(t)
	folders := count(t, st, `SELECT COUNT(*) FROM folders`)
	bookmarks := count(t, st, `SELECT COUNT(*) FROM bookmarks`)
	changes := count(t, st, `SELECT COUNT(*) FROM sync_changes`)

	deep := &transfer.Plan{Format: "test"}
	path := []string{}
	for i := 0; i < 8; i++ {
		path = append(path, "L")
		deep.Folders = append(deep.Folders, append([]string(nil), path...))
	}
	if _, err := st.ApplyImport(ctx, owner, deep, nil, "Imported"); err == nil {
		t.Fatal("8 source levels under an import folder must be refused")
	}
	// A failure in the middle of the bookmarks: the folder name is invalid.
	if _, err := st.ApplyImport(ctx, owner, samplePlan(), nil, "   "); err == nil {
		t.Fatal("blank root name must be refused")
	}
	if count(t, st, `SELECT COUNT(*) FROM folders`) != folders ||
		count(t, st, `SELECT COUNT(*) FROM bookmarks`) != bookmarks ||
		count(t, st, `SELECT COUNT(*) FROM sync_changes`) != changes ||
		count(t, st, `SELECT COUNT(*) FROM imports`) != 0 {
		t.Fatal("a failed import left rows behind")
	}
}

func TestImportDepthBudget(t *testing.T) {
	ctx := context.Background()
	st, owner := importStore(t)
	top, err := st.ImportDepthBudget(ctx, owner, nil)
	if err != nil || top != MaxFolderDepth-1 {
		t.Fatalf("top = %d, %v", top, err)
	}
	f, err := st.CreateFolder(ctx, owner, nil, "P", nil)
	if err != nil {
		t.Fatal(err)
	}
	id := f.ID
	if got, _ := st.ImportDepthBudget(ctx, owner, &id); got != MaxFolderDepth-2 {
		t.Errorf("under a top-level folder = %d", got)
	}
	missing := "nope"
	if _, err := st.ImportDepthBudget(ctx, owner, &missing); !errors.Is(err, ErrNotFound) {
		t.Errorf("unknown parent err = %v", err)
	}
}

func TestUndoImport(t *testing.T) {
	ctx := context.Background()
	st, owner := importStore(t)
	res, err := st.ApplyImport(ctx, owner, samplePlan(), nil, "Imported")
	if err != nil {
		t.Fatal(err)
	}
	// The owner adds a bookmark of their own to an imported folder.
	var work string
	if err := st.db.QueryRowContext(ctx, `SELECT id FROM folders WHERE import_id = ? AND name = 'Work'`, res.ID).Scan(&work); err != nil {
		t.Fatal(err)
	}
	if _, _, err := st.CreateBookmark(ctx, owner, work, "Mine", "https://mine.example/", "https://mine.example/"); err != nil {
		t.Fatal(err)
	}

	undo, err := st.UndoImport(ctx, owner, res.ID)
	if err != nil {
		t.Fatal(err)
	}
	if undo.Bookmarks != 4 {
		t.Errorf("undone bookmarks = %d", undo.Bookmarks)
	}
	// Docs is empty and goes; Work keeps the owner's bookmark, and so does the root above it.
	if undo.Folders != 1 {
		t.Errorf("undone folders = %d, want 1 (Docs)", undo.Folders)
	}
	if n := count(t, st, `SELECT COUNT(*) FROM bookmarks WHERE import_id = ? AND deleted_at IS NULL`, res.ID); n != 0 {
		t.Errorf("%d imported bookmarks still live", n)
	}
	if n := count(t, st, `SELECT COUNT(*) FROM bookmarks WHERE title = 'Mine' AND deleted_at IS NULL`); n != 1 {
		t.Errorf("the owner's own bookmark was removed")
	}
	// Recently deleted lists them, so they can be restored.
	deleted, err := st.ListDeletedBookmarks(ctx, owner, 100)
	if err != nil || len(deleted) != 4 {
		t.Errorf("recently deleted = %d, %v", len(deleted), err)
	}

	if _, err := st.UndoImport(ctx, owner, res.ID); !errors.Is(err, ErrConflict) {
		t.Errorf("second undo err = %v, want ErrConflict", err)
	}
	if _, err := st.UndoImport(ctx, owner, "nope"); !errors.Is(err, ErrNotFound) {
		t.Errorf("unknown import err = %v, want ErrNotFound", err)
	}
}

func TestUndoImportRemovesEmptyFolders(t *testing.T) {
	ctx := context.Background()
	st, owner := importStore(t)
	res, err := st.ApplyImport(ctx, owner, samplePlan(), nil, "Imported")
	if err != nil {
		t.Fatal(err)
	}
	undo, err := st.UndoImport(ctx, owner, res.ID)
	if err != nil {
		t.Fatal(err)
	}
	if undo.Folders != 3 {
		t.Errorf("undone folders = %d, want 3", undo.Folders)
	}
	if n := count(t, st, `SELECT COUNT(*) FROM folders WHERE import_id = ? AND deleted_at IS NULL`, res.ID); n != 0 {
		t.Errorf("%d imported folders still live", n)
	}
}

func TestMigrateTwiceKeepsImports(t *testing.T) {
	ctx := context.Background()
	st, owner := importStore(t)
	if _, err := st.ApplyImport(ctx, owner, samplePlan(), nil, "Imported"); err != nil {
		t.Fatal(err)
	}
	if err := st.Migrate(ctx); err != nil {
		t.Fatalf("second migrate: %v", err)
	}
	if n := count(t, st, `SELECT COUNT(*) FROM imports`); n != 1 {
		t.Errorf("imports = %d", n)
	}
}

func TestExportSetSubtreeAndNullDescription(t *testing.T) {
	ctx := context.Background()
	st, owner := importStore(t)
	// Rows written before the description column existed hold NULL there.
	if _, err := st.db.ExecContext(ctx, `UPDATE bookmarks SET description = NULL`); err != nil {
		t.Fatal(err)
	}
	all, err := st.ExportSet(ctx, owner, "")
	if err != nil {
		t.Fatal(err)
	}
	if len(all.Folders) == 0 || len(all.Bookmarks) == 0 {
		t.Fatalf("seeded vault exported nothing: %d folders, %d bookmarks", len(all.Folders), len(all.Bookmarks))
	}
	stash, _ := st.folderIDByKind(ctx, owner, "stash")
	part, err := st.ExportSet(ctx, owner, stash)
	if err != nil {
		t.Fatal(err)
	}
	if len(part.Folders) != 1 || part.Folders[0].ParentID != "" {
		t.Fatalf("partial folders = %+v", part.Folders)
	}
	for _, b := range part.Bookmarks {
		if b.FolderID != stash {
			t.Errorf("bookmark from another folder in a partial export: %+v", b)
		}
	}
	if _, err := st.ExportSet(ctx, owner, "nope"); !errors.Is(err, ErrNotFound) {
		t.Errorf("unknown folder err = %v", err)
	}
}

// A database from before 2026-11-28 holds the default folder as kind "inbox", named Inbox. The
// migration renames it in place and tells paired browsers.
func TestMigrationRenamesTheOldDefaultFolder(t *testing.T) {
	ctx := context.Background()
	st, owner := importStore(t)
	var id string
	if err := st.db.QueryRowContext(ctx, `SELECT id FROM folders WHERE owner_id = ? AND system_kind = 'stash'`, owner).Scan(&id); err != nil {
		t.Fatal(err)
	}
	// Put the database back as an older release left it, with a custom folder already called Stash.
	if _, err := st.db.ExecContext(ctx, `UPDATE folders SET system_kind = 'inbox', name = 'Inbox' WHERE id = ?`, id); err != nil {
		t.Fatal(err)
	}
	if _, err := st.CreateFolder(ctx, owner, nil, "Stash", nil); err != nil {
		t.Fatal(err)
	}
	if _, err := st.db.ExecContext(ctx, `DELETE FROM store_migrations WHERE name = '2026-11-28-rename-default-folder'`); err != nil {
		t.Fatal(err)
	}
	before := count(t, st, `SELECT COUNT(*) FROM sync_changes WHERE owner_id = ?`, owner)
	bookmarks := count(t, st, `SELECT COUNT(*) FROM bookmarks WHERE folder_id = ?`, id)

	if err := st.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	var kind, name string
	if err := st.db.QueryRowContext(ctx, `SELECT system_kind, name FROM folders WHERE id = ?`, id).Scan(&kind, &name); err != nil {
		t.Fatal(err)
	}
	if kind != "stash" || name != "Stash" {
		t.Fatalf("default folder = %q %q, want stash Stash", kind, name)
	}
	if n := count(t, st, `SELECT COUNT(*) FROM bookmarks WHERE folder_id = ?`, id); n != bookmarks {
		t.Errorf("bookmarks in the folder: %d, want %d (same ID, nothing moved)", n, bookmarks)
	}
	if n := count(t, st, `SELECT COUNT(*) FROM folders WHERE owner_id = ? AND name = 'Stash (2)' AND system_kind = 'custom'`, owner); n != 1 {
		t.Errorf("the custom folder called Stash should step aside as Stash (2)")
	}
	if n := count(t, st, `SELECT COUNT(*) FROM sync_changes WHERE owner_id = ?`, owner) - before; n != 2 {
		t.Errorf("change feed rows = %d, want 2 (the default folder and the folder that stepped aside)", n)
	}
	// Running again changes nothing.
	if err := st.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	if n := count(t, st, `SELECT COUNT(*) FROM sync_changes WHERE owner_id = ?`, owner) - before; n != 2 {
		t.Errorf("a second Migrate wrote more changes: %d", n)
	}
}

func TestClampHistoryLimit(t *testing.T) {
	for in, want := range map[int]int{
		-1: DefaultHistoryLimit, 0: DefaultHistoryLimit, 1: 1, 100: 100, 500: 500, 501: 501,
		MaxHistoryLimit: MaxHistoryLimit, MaxHistoryLimit + 1: MaxHistoryLimit, 1 << 30: MaxHistoryLimit,
	} {
		if got := ClampHistoryLimit(in); got != want {
			t.Errorf("ClampHistoryLimit(%d) = %d, want %d", in, got, want)
		}
	}
}
