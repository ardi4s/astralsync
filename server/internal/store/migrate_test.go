package store

import (
	"context"
	"path/filepath"
	"testing"
)

func TestRenormalizeURLsRunsOnceAndKeepsDuplicates(t *testing.T) {
	ctx := context.Background()
	st, err := Open(filepath.Join(t.TempDir(), "renorm.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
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
	stash, err := st.folderIDByKind(ctx, owner.ID, "stash")
	if err != nil {
		t.Fatal(err)
	}
	// Rows written by the old normalizer: an empty path stayed empty.
	insert := func(id, url, key, deleted string) {
		t.Helper()
		var del any
		if deleted != "" {
			del = deleted
		}
		if _, err := st.db.ExecContext(ctx, `
			INSERT INTO bookmarks (id, owner_id, folder_id, title, url, normalized_url, created_at, updated_at, deleted_at)
			VALUES (?, ?, ?, 'x', ?, ?, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z', ?)`,
			id, owner.ID, stash, url, key, del); err != nil {
			t.Fatal(err)
		}
	}
	insert("old", "https://old.example", "https://old.example", "")
	// Two live rows that become one key: the second keeps its old key.
	insert("a", "https://dup.example/", "https://dup.example/", "")
	insert("b", "https://dup.example", "https://dup.example", "")
	// A deleted row may share the new key with a live one; it is not in the unique index.
	insert("gone", "https://old.example", "https://old.example", "2026-01-02T00:00:00Z")

	if _, err := st.db.ExecContext(ctx, `DELETE FROM store_migrations`); err != nil {
		t.Fatal(err)
	}
	if err := st.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	key := func(id string) string {
		var k string
		if err := st.db.QueryRowContext(ctx, `SELECT normalized_url FROM bookmarks WHERE id = ?`, id).Scan(&k); err != nil {
			t.Fatal(err)
		}
		return k
	}
	if got := key("old"); got != "https://old.example/" {
		t.Fatalf("old key = %q", got)
	}
	if got := key("gone"); got != "https://old.example/" {
		t.Fatalf("deleted row key = %q", got)
	}
	if key("a") != "https://dup.example/" || key("b") != "https://dup.example" {
		t.Fatalf("duplicate keys = %q, %q", key("a"), key("b"))
	}

	// Saving the address again now finds the existing bookmark.
	_, created, err := st.CreateBookmark(ctx, owner.ID, "", "again", "https://old.example/", "https://old.example/")
	if err != nil || created {
		t.Fatalf("created = %v, err = %v", created, err)
	}

	// A second Migrate does not run it again.
	if _, err := st.db.ExecContext(ctx, `UPDATE bookmarks SET normalized_url = 'sentinel' WHERE id = 'old'`); err != nil {
		t.Fatal(err)
	}
	if err := st.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	if key("old") != "sentinel" {
		t.Fatal("migration ran twice")
	}
}
