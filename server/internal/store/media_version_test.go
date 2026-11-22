package store

import (
	"context"
	"path/filepath"
	"testing"
)

func TestOlderMediaVersionIsProcessedAgain(t *testing.T) {
	ctx := context.Background()
	st, err := Open(filepath.Join(t.TempDir(), "test.db"))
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

	pending, err := st.BookmarksNeedingMeta(ctx, 1000)
	if err != nil || len(pending) == 0 {
		t.Fatalf("pending = %d, err %v; want seeded bookmarks", len(pending), err)
	}
	for _, target := range pending {
		if err := st.MarkMetaChecked(ctx, target.OwnerID, target.ID); err != nil {
			t.Fatal(err)
		}
	}
	if again, _ := st.BookmarksNeedingMeta(ctx, 1000); len(again) != 0 {
		t.Fatalf("after processing, %d still pending", len(again))
	}

	// A bookmark processed before covers were re-encoded.
	if _, err := st.db.ExecContext(ctx, `UPDATE bookmarks SET media_version = 0 WHERE id = ?`, pending[0].ID); err != nil {
		t.Fatal(err)
	}
	again, err := st.BookmarksNeedingMeta(ctx, 1000)
	if err != nil || len(again) != 1 || again[0].ID != pending[0].ID {
		t.Fatalf("pending after downgrade = %+v, err %v", again, err)
	}
}
