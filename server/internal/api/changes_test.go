package api_test

import (
	"context"
	"net/http"
	"path/filepath"
	"strconv"
	"testing"
	"time"

	"github.com/astralsync/astralsync/server/internal/store"
)

type changeJSON struct {
	Cursor     int64  `json:"cursor"`
	EntityType string `json:"entityType"`
	EntityID   string `json:"entityId"`
	Operation  string `json:"operation"`
	Version    int    `json:"version"`
	Folder     *struct {
		Name string `json:"name"`
	} `json:"folder"`
	Bookmark *struct {
		URL      string `json:"url"`
		FolderID string `json:"folderId"`
		Position int    `json:"position"`
	} `json:"bookmark"`
}

type changesPage struct {
	Changes []changeJSON `json:"changes"`
	Cursor  int64        `json:"cursor"`
	HasMore bool         `json:"hasMore"`
}

func (e *testEnv) snapshotCursor(t *testing.T, key string) int64 {
	t.Helper()
	return decode[struct {
		Cursor int64 `json:"cursor"`
	}](t, e.asDevice(t, key, http.MethodGet, "/api/sync/snapshot", nil)).Cursor
}

func (e *testEnv) changes(t *testing.T, key string, since int64, extra string) changesPage {
	t.Helper()
	return decode[changesPage](t, e.asDevice(t, key, http.MethodGet, "/api/sync/changes?since="+strconv.FormatInt(since, 10)+extra, nil))
}

func (e *testEnv) createBookmarkID(t *testing.T, url string, folderID string) string {
	t.Helper()
	// A title keeps the background metadata fetch from renaming (and re-versioning) it.
	body := map[string]any{"url": url, "title": "Test " + url}
	if folderID != "" {
		body["folderId"] = folderID
	}
	return decode[struct {
		Bookmark struct {
			ID string `json:"id"`
		} `json:"bookmark"`
	}](t, e.request(t, http.MethodPost, "/api/bookmarks", body, true)).Bookmark.ID
}

func TestChangesFeedReportsUpsertsAndTombstones(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)
	start := env.snapshotCursor(t, key)

	folder := env.mustCreateFolder(t, "Reading", nil)
	id := env.createBookmarkID(t, "https://example.com/feed-1", folder.ID)

	page := env.changes(t, key, start, "")
	if page.HasMore || len(page.Changes) < 2 {
		t.Fatalf("page = %+v", page)
	}
	byEntity := map[string]changeJSON{}
	for _, c := range page.Changes {
		byEntity[c.EntityType+"/"+c.EntityID] = c
	}
	if c := byEntity["folder/"+folder.ID]; c.Operation != "upsert" || c.Folder == nil || c.Folder.Name != "Reading" {
		t.Fatalf("folder change = %+v", c)
	}
	if c := byEntity["bookmark/"+id]; c.Operation != "upsert" || c.Bookmark == nil || c.Bookmark.FolderID != folder.ID {
		t.Fatalf("bookmark change = %+v", c)
	}
	if page.Cursor <= start {
		t.Fatalf("cursor did not advance: %d -> %d", start, page.Cursor)
	}

	// Nothing new: the cursor stays and the page is empty.
	idle := env.changes(t, key, page.Cursor, "")
	if len(idle.Changes) != 0 || idle.Cursor != page.Cursor || idle.HasMore {
		t.Fatalf("idle page = %+v", idle)
	}

	// A delete is reported as a tombstone, with the bumped version.
	expectStatus(t, env.request(t, http.MethodDelete, "/api/bookmarks/"+id, nil, true), http.StatusNoContent)
	after := env.changes(t, key, page.Cursor, "")
	if len(after.Changes) != 1 {
		t.Fatalf("after delete = %+v", after)
	}
	tomb := after.Changes[0]
	if tomb.Operation != "delete" || tomb.EntityID != id || tomb.Bookmark != nil || tomb.Version < 2 {
		t.Fatalf("tombstone = %+v", tomb)
	}
}

func TestChangesCollapseRepeatedEntries(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)
	start := env.snapshotCursor(t, key)

	id := env.createBookmarkID(t, "https://example.com/collapse", "")
	for i := 0; i < 3; i++ {
		expectStatus(t, env.request(t, http.MethodPatch, "/api/bookmarks/"+id, map[string]any{
			"title": "Edit " + strconv.Itoa(i), "description": "", "folderId": "stash", "tags": []any{},
		}, true), http.StatusOK)
	}

	page := env.changes(t, key, start, "")
	count := 0
	for _, c := range page.Changes {
		if c.EntityID == id {
			count++
		}
	}
	if count != 1 {
		t.Fatalf("expected the bookmark once, got %d in %+v", count, page.Changes)
	}
}

func TestChangesPaginateWithoutGaps(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)
	start := env.snapshotCursor(t, key)

	var want []string
	for i := 0; i < 5; i++ {
		want = append(want, env.createBookmarkID(t, "https://example.com/page-"+strconv.Itoa(i), ""))
	}

	var got []string
	cursor := start
	for pages := 0; pages < 10; pages++ {
		page := env.changes(t, key, cursor, "&limit=2")
		for _, c := range page.Changes {
			got = append(got, c.EntityID)
		}
		if page.Cursor < cursor {
			t.Fatalf("cursor went backwards: %d -> %d", cursor, page.Cursor)
		}
		cursor = page.Cursor
		if !page.HasMore {
			break
		}
	}
	if len(got) != len(want) {
		t.Fatalf("got %d changes, want %d (%v)", len(got), len(want), got)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("order differs at %d: %v vs %v", i, got, want)
		}
	}
}

func TestChangesRejectBadParameters(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)
	for _, path := range []string{"/api/sync/changes?since=abc", "/api/sync/changes?since=-1", "/api/sync/changes?limit=0"} {
		expectStatus(t, env.asDevice(t, key, http.MethodGet, path, nil), http.StatusBadRequest)
	}
}

func TestBulkDeleteWritesTombstones(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)
	a := env.createBookmarkID(t, "https://example.com/bulk-a", "")
	b := env.createBookmarkID(t, "https://example.com/bulk-b", "")
	start := env.snapshotCursor(t, key)

	expectStatus(t, env.request(t, http.MethodPost, "/api/bookmarks/bulk-delete", map[string]any{"ids": []string{a, b, "ghost"}}, true), http.StatusOK)

	page := env.changes(t, key, start, "")
	deleted := map[string]bool{}
	for _, c := range page.Changes {
		if c.Operation == "delete" {
			deleted[c.EntityID] = true
		}
	}
	if !deleted[a] || !deleted[b] || len(deleted) != 2 {
		t.Fatalf("tombstones = %v", deleted)
	}
}

type deletedList struct {
	Bookmarks []struct {
		ID           string `json:"id"`
		URL          string `json:"url"`
		FolderName   string `json:"folderName"`
		FolderExists bool   `json:"folderExists"`
	} `json:"bookmarks"`
	RetentionDays int `json:"retentionDays"`
}

func TestRecentlyDeletedAndRestore(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)

	folder := env.mustCreateFolder(t, "Reading", nil)
	id := env.createBookmarkID(t, "https://example.com/restore-me", folder.ID)
	expectStatus(t, env.request(t, http.MethodDelete, "/api/bookmarks/"+id, nil, true), http.StatusNoContent)

	list := decode[deletedList](t, env.request(t, http.MethodGet, "/api/bookmarks/deleted", nil, false))
	if list.RetentionDays != 90 || len(list.Bookmarks) != 1 || list.Bookmarks[0].ID != id ||
		list.Bookmarks[0].FolderName != "Reading" || !list.Bookmarks[0].FolderExists {
		t.Fatalf("deleted = %+v", list)
	}

	before := env.snapshotCursor(t, key)
	restored := decode[struct {
		Bookmark struct {
			ID       string `json:"id"`
			FolderID string `json:"folderId"`
			Version  int    `json:"version"`
		} `json:"bookmark"`
	}](t, env.request(t, http.MethodPost, "/api/bookmarks/"+id+"/restore", map[string]any{}, true))
	if restored.Bookmark.ID != id || restored.Bookmark.FolderID != folder.ID || restored.Bookmark.Version < 3 {
		t.Fatalf("restored = %+v", restored)
	}

	// The restore is an upsert in the feed, so other devices get it back.
	page := env.changes(t, key, before, "")
	found := false
	for _, c := range page.Changes {
		if c.EntityID == id && c.Operation == "upsert" {
			found = true
		}
	}
	if !found {
		t.Fatalf("restore not in feed: %+v", page.Changes)
	}

	if after := decode[deletedList](t, env.request(t, http.MethodGet, "/api/bookmarks/deleted", nil, false)); len(after.Bookmarks) != 0 {
		t.Fatalf("still listed as deleted: %+v", after)
	}
	expectStatus(t, env.request(t, http.MethodPost, "/api/bookmarks/"+id+"/restore", map[string]any{}, true), http.StatusNotFound)
}

func TestRestoreFallsBackToStashWhenFolderIsGone(t *testing.T) {
	env := newEnv(t)
	stash := env.folderByKind(t, "stash")

	folder := env.mustCreateFolder(t, "Temporary", nil)
	id := env.createBookmarkID(t, "https://example.com/orphan", folder.ID)
	expectStatus(t, env.request(t, http.MethodDelete, "/api/bookmarks/"+id, nil, true), http.StatusNoContent)
	expectStatus(t, env.request(t, http.MethodDelete, "/api/folders/"+folder.ID+"?cascade=true", nil, true), http.StatusNoContent)

	list := decode[deletedList](t, env.request(t, http.MethodGet, "/api/bookmarks/deleted", nil, false))
	if len(list.Bookmarks) != 1 || list.Bookmarks[0].FolderExists {
		t.Fatalf("deleted = %+v", list)
	}

	restored := decode[struct {
		Bookmark struct {
			FolderID string `json:"folderId"`
		} `json:"bookmark"`
	}](t, env.request(t, http.MethodPost, "/api/bookmarks/"+id+"/restore", map[string]any{}, true))
	if restored.Bookmark.FolderID != stash.ID {
		t.Fatalf("restored into %q, want Stash %q", restored.Bookmark.FolderID, stash.ID)
	}
}

func TestRestoreRefusesWhenTheURLIsLiveAgain(t *testing.T) {
	env := newEnv(t)
	id := env.createBookmarkID(t, "https://example.com/again", "")
	expectStatus(t, env.request(t, http.MethodDelete, "/api/bookmarks/"+id, nil, true), http.StatusNoContent)
	env.createBookmarkID(t, "https://example.com/again", "") // saved a second time

	expectStatus(t, env.request(t, http.MethodPost, "/api/bookmarks/"+id+"/restore", map[string]any{}, true), http.StatusConflict)
}

func TestRestoreNeedsCSRF(t *testing.T) {
	env := newEnv(t)
	id := env.createBookmarkID(t, "https://example.com/csrf-restore", "")
	expectStatus(t, env.request(t, http.MethodDelete, "/api/bookmarks/"+id, nil, true), http.StatusNoContent)
	expectStatus(t, env.request(t, http.MethodPost, "/api/bookmarks/"+id+"/restore", map[string]any{}, false), http.StatusForbidden)
}

func TestSnapshotIncludesPositionsAndIsNotCapped(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)

	// More than the 500-row listing limit.
	const extra = 520
	for i := 0; i < extra; i++ {
		env.createBookmarkID(t, "https://example.com/many-"+strconv.Itoa(i), "")
	}
	snapshot := decode[struct {
		Bookmarks []struct {
			Position int `json:"position"`
		} `json:"bookmarks"`
	}](t, env.asDevice(t, key, http.MethodGet, "/api/sync/snapshot", nil))
	if len(snapshot.Bookmarks) < extra {
		t.Fatalf("snapshot returned %d bookmarks, want at least %d", len(snapshot.Bookmarks), extra)
	}
}

func TestPurgeExpiredForcesResync(t *testing.T) {
	st, err := store.Open(filepath.Join(t.TempDir(), "purge.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = st.Close() })
	ctx := context.Background()
	if err := st.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	if err := st.Seed(ctx); err != nil {
		t.Fatal(err)
	}
	ownerRow, err := st.Owner(ctx)
	if err != nil {
		t.Fatal(err)
	}
	owner := ownerRow.ID

	bookmark, _, err := st.CreateBookmark(ctx, owner, "", "Old", "https://example.com/old", "https://example.com/old")
	if err != nil {
		t.Fatal(err)
	}
	if err := st.DeleteBookmark(ctx, owner, bookmark.ID); err != nil {
		t.Fatal(err)
	}

	// Nothing is old enough yet.
	result, err := st.PurgeExpired(ctx, time.Now(), store.TombstoneRetention)
	if err != nil {
		t.Fatal(err)
	}
	if result.ChangeEntries != 0 || result.Bookmarks != 0 {
		t.Fatalf("early purge removed %+v", result)
	}
	if _, err := st.Changes(ctx, owner, 0, 10); err != nil {
		t.Fatalf("changes before purge: %v", err)
	}

	// 100 days later the tombstone and its log entries are gone.
	future := time.Now().Add(100 * 24 * time.Hour)
	result, err = st.PurgeExpired(ctx, future, store.TombstoneRetention)
	if err != nil {
		t.Fatal(err)
	}
	if result.ChangeEntries < 2 || result.Bookmarks != 1 {
		t.Fatalf("purge result = %+v", result)
	}
	if _, err := st.Changes(ctx, owner, 0, 10); err != store.ErrCursorExpired {
		t.Fatalf("old cursor error = %v, want ErrCursorExpired", err)
	}

	// Running it again changes nothing, and a fresh cursor still works.
	again, err := st.PurgeExpired(ctx, future, store.TombstoneRetention)
	if err != nil {
		t.Fatal(err)
	}
	if again.ChangeEntries != 0 || again.Bookmarks != 0 {
		t.Fatalf("second purge removed %+v", again)
	}
	snapshot, err := st.SyncSnapshot(ctx, owner)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := st.Changes(ctx, owner, snapshot.Cursor, 10); err != nil {
		t.Fatalf("changes at a fresh cursor: %v", err)
	}
}

func TestPurgeDeletedBookmarks(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)

	live := env.createBookmarkID(t, "https://example.com/purge-live", "")
	one := env.createBookmarkID(t, "https://example.com/purge-one", "")
	two := env.createBookmarkID(t, "https://example.com/purge-two", "")
	three := env.createBookmarkID(t, "https://example.com/purge-three", "")
	for _, id := range []string{one, two, three} {
		expectStatus(t, env.request(t, http.MethodDelete, "/api/bookmarks/"+id, nil, true), http.StatusNoContent)
	}

	// One bookmark: gone for good, and the others stay in the trash.
	expectStatus(t, env.request(t, http.MethodDelete, "/api/bookmarks/deleted/"+one, nil, true), http.StatusOK)
	list := decode[deletedList](t, env.request(t, http.MethodGet, "/api/bookmarks/deleted", nil, false))
	if len(list.Bookmarks) != 2 {
		t.Fatalf("after purging one: %+v", list)
	}
	expectStatus(t, env.request(t, http.MethodPost, "/api/bookmarks/"+one+"/restore", map[string]any{}, true), http.StatusNotFound)
	// A live bookmark is not in the trash, so it cannot be purged this way.
	expectStatus(t, env.request(t, http.MethodDelete, "/api/bookmarks/deleted/"+live, nil, true), http.StatusNotFound)
	if code, _ := env.get(t, live); code != http.StatusOK {
		t.Fatalf("live bookmark after a purge attempt: %d", code)
	}

	// A browser that missed the deletion still hears about it.
	page := env.changes(t, key, 0, "")
	reported := false
	for _, c := range page.Changes {
		if c.EntityID == one && c.Operation == "delete" {
			reported = true
		}
	}
	if !reported {
		t.Fatalf("purged bookmark not reported as a delete: %+v", page.Changes)
	}

	// Empty the trash.
	purged := decode[struct {
		Purged int `json:"purged"`
	}](t, env.request(t, http.MethodDelete, "/api/bookmarks/deleted", nil, true))
	if purged.Purged != 2 {
		t.Fatalf("purged = %d, want 2", purged.Purged)
	}
	if after := decode[deletedList](t, env.request(t, http.MethodGet, "/api/bookmarks/deleted", nil, false)); len(after.Bookmarks) != 0 {
		t.Fatalf("trash not empty: %+v", after)
	}
}

func TestPurgeDeletedNeedsCSRFAndASession(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)
	id := env.createBookmarkID(t, "https://example.com/purge-csrf", "")
	expectStatus(t, env.request(t, http.MethodDelete, "/api/bookmarks/"+id, nil, true), http.StatusNoContent)
	expectStatus(t, env.request(t, http.MethodDelete, "/api/bookmarks/deleted", nil, false), http.StatusForbidden)
	response := env.asDevice(t, key, http.MethodDelete, "/api/bookmarks/deleted", nil)
	if response.StatusCode == http.StatusOK {
		t.Fatalf("a device key emptied the trash")
	}
	response.Body.Close()
	if list := decode[deletedList](t, env.request(t, http.MethodGet, "/api/bookmarks/deleted", nil, false)); len(list.Bookmarks) != 1 {
		t.Fatalf("trash changed: %+v", list)
	}
}
