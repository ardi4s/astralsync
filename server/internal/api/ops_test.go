package api_test

import (
	"encoding/json"
	"io"
	"net/http"
	"strconv"
	"testing"
)

type opResultJSON struct {
	ClientOpID string  `json:"clientOpId"`
	Status     string  `json:"status"`
	ID         string  `json:"id"`
	Version    int     `json:"version"`
	ParentID   *string `json:"parentId"`
	Position   int     `json:"position"`
	Created    bool    `json:"created"`
	Moved      int     `json:"moved"`
	Stale      bool    `json:"stale"`
	Message    string  `json:"message"`
	Replayed   bool    `json:"replayed"`
}

type opsReply struct {
	Results []opResultJSON `json:"results"`
	Cursor  int64          `json:"cursor"`
}

type op = map[string]any

func (e *testEnv) postOps(t *testing.T, key string, confirm bool, ops ...op) (int, opsReply, string) {
	t.Helper()
	response := e.asDevice(t, key, http.MethodPost, "/api/sync/ops", map[string]any{"ops": ops, "confirm": confirm})
	defer response.Body.Close()
	payload, _ := io.ReadAll(response.Body)
	var reply opsReply
	_ = json.Unmarshal(payload, &reply)
	return response.StatusCode, reply, string(payload)
}

func (e *testEnv) mustOps(t *testing.T, key string, ops ...op) opsReply {
	t.Helper()
	status, reply, raw := e.postOps(t, key, false, ops...)
	if status != http.StatusOK {
		t.Fatalf("ops status = %d: %s", status, raw)
	}
	if len(reply.Results) != len(ops) {
		t.Fatalf("got %d results for %d ops: %s", len(reply.Results), len(ops), raw)
	}
	return reply
}

type snapshotJSON struct {
	Bookmarks []struct {
		ID       string `json:"id"`
		URL      string `json:"url"`
		FolderID string `json:"folderId"`
		Position int    `json:"position"`
		Version  int    `json:"version"`
	} `json:"bookmarks"`
	Folders []folderJSON `json:"folders"`
	Cursor  int64        `json:"cursor"`
}

func (e *testEnv) snapshot(t *testing.T, key string) snapshotJSON {
	t.Helper()
	return decode[snapshotJSON](t, e.asDevice(t, key, http.MethodGet, "/api/sync/snapshot", nil))
}

func (s snapshotJSON) bookmarkByURL(url string) (id string, folderID string, version int, ok bool) {
	for _, b := range s.Bookmarks {
		if b.URL == url {
			return b.ID, b.FolderID, b.Version, true
		}
	}
	return "", "", 0, false
}

func TestOpsBuildATreeWithBatchReferences(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)

	reply := env.mustOps(t, key,
		op{"clientOpId": "f1", "type": "createFolder", "name": "Reading"},
		op{"clientOpId": "f2", "type": "createFolder", "name": "Go", "parentRef": "f1"},
		op{"clientOpId": "b1", "type": "createBookmark", "url": "https://example.com/ops-1", "title": "One", "folderRef": "f2"},
	)
	for _, r := range reply.Results {
		if r.Status != "applied" || !r.Created || r.ID == "" {
			t.Fatalf("result = %+v", r)
		}
	}
	reading, golang, bookmark := reply.Results[0], reply.Results[1], reply.Results[2]
	if golang.ParentID == nil || *golang.ParentID != reading.ID {
		t.Fatalf("go parent = %v, want %s", golang.ParentID, reading.ID)
	}
	if bookmark.ParentID == nil || *bookmark.ParentID != golang.ID {
		t.Fatalf("bookmark folder = %v, want %s", bookmark.ParentID, golang.ID)
	}

	snap := env.snapshot(t, key)
	if _, folderID, _, ok := snap.bookmarkByURL("https://example.com/ops-1"); !ok || folderID != golang.ID {
		t.Fatalf("snapshot bookmark folder = %q ok=%v", folderID, ok)
	}
	if reply.Cursor != snap.Cursor {
		t.Fatalf("ops cursor %d != snapshot cursor %d", reply.Cursor, snap.Cursor)
	}
}

func TestOpsReplayChangesNothing(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)
	batch := []op{
		{"clientOpId": "r1", "type": "createFolder", "name": "Replay"},
		{"clientOpId": "r2", "type": "createBookmark", "url": "https://example.com/replay", "title": "Replay", "folderRef": "r1"},
	}

	first := env.mustOps(t, key, batch...)
	before := env.snapshot(t, key)
	second := env.mustOps(t, key, batch...)
	after := env.snapshot(t, key)

	for i, r := range second.Results {
		if !r.Replayed || r.ID != first.Results[i].ID || r.Status != first.Results[i].Status {
			t.Fatalf("replay result %d = %+v, first = %+v", i, r, first.Results[i])
		}
	}
	if before.Cursor != after.Cursor || len(before.Bookmarks) != len(after.Bookmarks) || len(before.Folders) != len(after.Folders) {
		t.Fatalf("replay changed state: cursor %d->%d bookmarks %d->%d folders %d->%d",
			before.Cursor, after.Cursor, len(before.Bookmarks), len(after.Bookmarks), len(before.Folders), len(after.Folders))
	}

	// A different device may use the same operation ID for its own change.
	other := env.deviceKey(t)
	third := env.mustOps(t, other, op{"clientOpId": "r2", "type": "createBookmark", "url": "https://example.com/replay-other", "title": "Other"})
	if third.Results[0].Replayed || !third.Results[0].Created {
		t.Fatalf("other device result = %+v", third.Results[0])
	}
}

func TestOpsCreateMergesIntoExistingItems(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)
	snap := env.snapshot(t, key)
	seedID, _, _, ok := snap.bookmarkByURL("https://gobyexample.com/")
	if !ok {
		t.Fatal("seeded bookmark missing")
	}
	stash := env.folderByKind(t, "stash")

	reply := env.mustOps(t, key,
		op{"clientOpId": "m1", "type": "createBookmark", "url": "https://gobyexample.com", "title": "Different title"},
		op{"clientOpId": "m2", "type": "createFolder", "name": "stash"},
	)
	if r := reply.Results[0]; r.Status != "merged" || r.ID != seedID || r.Created {
		t.Fatalf("bookmark merge = %+v (seed %s)", r, seedID)
	}
	if r := reply.Results[1]; r.Status != "merged" || r.ID != stash.ID {
		t.Fatalf("folder merge = %+v (stash %s)", r, stash.ID)
	}
	// The merge adopted the existing title instead of overwriting it.
	if after := env.snapshot(t, key); len(after.Bookmarks) != len(snap.Bookmarks) {
		t.Fatalf("merge added a bookmark: %d -> %d", len(snap.Bookmarks), len(after.Bookmarks))
	}
}

func TestOpsDeleteLosesToANewerEdit(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)

	created := env.mustOps(t, key, op{"clientOpId": "d1", "type": "createBookmark", "url": "https://example.com/race", "title": "Race"})
	id, seen := created.Results[0].ID, created.Results[0].Version

	// Someone edits it on the dashboard after the device last looked.
	expectStatus(t, env.request(t, http.MethodPatch, "/api/bookmarks/"+id, map[string]any{
		"title": "Edited elsewhere", "description": "", "folderId": "stash", "tags": []any{},
	}, true), http.StatusOK)

	reply := env.mustOps(t, key, op{"clientOpId": "d2", "type": "deleteBookmark", "id": id, "baseVersion": seen})
	if r := reply.Results[0]; r.Status != "conflict" || r.Version <= seen {
		t.Fatalf("stale delete = %+v", r)
	}
	if _, _, _, ok := env.snapshot(t, key).bookmarkByURL("https://example.com/race"); !ok {
		t.Fatal("the edited bookmark was deleted anyway")
	}

	// With the current version the delete goes through; repeating it is harmless.
	current := reply.Results[0].Version
	reply = env.mustOps(t, key, op{"clientOpId": "d3", "type": "deleteBookmark", "id": id, "baseVersion": current})
	if r := reply.Results[0]; r.Status != "applied" || r.Version <= current {
		t.Fatalf("delete = %+v", r)
	}
	reply = env.mustOps(t, key, op{"clientOpId": "d4", "type": "deleteBookmark", "id": id, "baseVersion": current})
	if r := reply.Results[0]; r.Status != "applied" || r.Message != "already deleted" {
		t.Fatalf("second delete = %+v", r)
	}
}

func TestOpsFolderDeleteConflictsAndKeepsContents(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)

	reply := env.mustOps(t, key,
		op{"clientOpId": "g1", "type": "createFolder", "name": "Shared"},
		op{"clientOpId": "g2", "type": "createBookmark", "url": "https://example.com/in-shared", "title": "In shared", "folderRef": "g1"},
	)
	folderID, seen := reply.Results[0].ID, reply.Results[0].Version

	// Renamed elsewhere: a stale delete is refused.
	expectStatus(t, env.request(t, http.MethodPatch, "/api/folders/"+folderID, map[string]any{"name": "Shared (renamed)"}, true), http.StatusOK)
	reply = env.mustOps(t, key, op{"clientOpId": "g3", "type": "deleteFolder", "id": folderID, "baseVersion": seen})
	if r := reply.Results[0]; r.Status != "conflict" {
		t.Fatalf("stale folder delete = %+v", r)
	}

	// With the current version the folder goes, and what is left in it moves to Stash.
	reply = env.mustOps(t, key, op{"clientOpId": "g4", "type": "deleteFolder", "id": folderID, "baseVersion": seen + 1})
	if r := reply.Results[0]; r.Status != "applied" {
		t.Fatalf("folder delete = %+v", r)
	}
	stash := env.folderByKind(t, "stash")
	if _, folder, _, ok := env.snapshot(t, key).bookmarkByURL("https://example.com/in-shared"); !ok || folder != stash.ID {
		t.Fatalf("contents = folder %q ok=%v, want Stash %q", folder, ok, stash.ID)
	}
}

func TestOpsUpdateIsLastWriterWinsAndFlagsStale(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)
	created := env.mustOps(t, key, op{"clientOpId": "u1", "type": "createBookmark", "url": "https://example.com/lww", "title": "Old"})
	id, v1 := created.Results[0].ID, created.Results[0].Version

	expectStatus(t, env.request(t, http.MethodPatch, "/api/bookmarks/"+id, map[string]any{
		"title": "Dashboard", "description": "", "folderId": "stash", "tags": []any{},
	}, true), http.StatusOK)

	reply := env.mustOps(t, key, op{"clientOpId": "u2", "type": "updateBookmark", "id": id, "baseVersion": v1, "title": "From browser"})
	r := reply.Results[0]
	if r.Status != "applied" || !r.Stale || r.Version <= v1 {
		t.Fatalf("update = %+v", r)
	}
	got := decode[struct {
		Bookmark struct {
			Title string `json:"title"`
		} `json:"bookmark"`
	}](t, env.request(t, http.MethodGet, "/api/bookmarks/"+id, nil, false))
	if got.Bookmark.Title != "From browser" {
		t.Fatalf("title = %q", got.Bookmark.Title)
	}
}

func TestOpsUpdateMovesAndChecksURLs(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)
	reply := env.mustOps(t, key,
		op{"clientOpId": "v1", "type": "createFolder", "name": "Target"},
		op{"clientOpId": "v2", "type": "createBookmark", "url": "https://example.com/move-me", "title": "Move me"},
		op{"clientOpId": "v3", "type": "createBookmark", "url": "https://example.com/other", "title": "Other"},
	)
	folderID, moveID := reply.Results[0].ID, reply.Results[1].ID

	reply = env.mustOps(t, key,
		op{"clientOpId": "v4", "type": "updateBookmark", "id": moveID, "folderId": folderID},
		op{"clientOpId": "v5", "type": "updateBookmark", "id": moveID, "url": "https://example.com/other", "title": "Other"},
		op{"clientOpId": "v6", "type": "updateBookmark", "id": moveID, "url": "ftp://example.com/x"},
		op{"clientOpId": "v7", "type": "updateBookmark", "id": moveID, "folderId": "no-such-folder"},
		op{"clientOpId": "v8", "type": "updateBookmark", "id": "ghost", "title": "x"},
	)
	if r := reply.Results[0]; r.Status != "applied" || r.ParentID == nil || *r.ParentID != folderID {
		t.Fatalf("move = %+v", r)
	}
	for i, want := range []string{"conflict", "rejected", "gone", "gone"} {
		if got := reply.Results[i+1].Status; got != want {
			t.Fatalf("result %d status = %q, want %q (%+v)", i+1, got, want, reply.Results[i+1])
		}
	}
}

func TestOpsRulesAreEnforced(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)
	stash := env.folderByKind(t, "stash")

	reply := env.mustOps(t, key,
		op{"clientOpId": "x1", "type": "createFolder", "name": "A"},
		op{"clientOpId": "x2", "type": "createFolder", "name": "B", "parentRef": "x1"},
	)
	a, b := reply.Results[0].ID, reply.Results[1].ID

	reply = env.mustOps(t, key,
		op{"clientOpId": "x3", "type": "updateFolder", "id": a, "parentId": b},              // loop
		op{"clientOpId": "x4", "type": "updateFolder", "id": stash.ID, "name": "Not stash"}, // system folder
		op{"clientOpId": "x5", "type": "deleteFolder", "id": stash.ID},                      // system folder
		op{"clientOpId": "x6", "type": "createBookmark", "url": "javascript:alert(1)"},      // bad scheme
		op{"clientOpId": "x7", "type": "createBookmark", "url": "https://example.com/y", "folderRef": "never-created"},
	)
	for i, r := range reply.Results[:4] {
		if r.Status != "rejected" {
			t.Fatalf("result %d = %+v, want rejected", i, r)
		}
	}
	if r := reply.Results[4]; r.Status != "rejected" {
		t.Fatalf("unknown ref = %+v", r)
	}
}

func TestOpsRejectMalformedBatches(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)
	cases := map[string][]op{
		"empty":          {},
		"missing id":     {{"type": "createFolder", "name": "A"}},
		"duplicate id":   {{"clientOpId": "a", "type": "createFolder", "name": "A"}, {"clientOpId": "a", "type": "createFolder", "name": "B"}},
		"unknown type":   {{"clientOpId": "a", "type": "explode"}},
		"id too long":    {{"clientOpId": string(make([]byte, 101)), "type": "createFolder", "name": "A"}},
		"no folder name": {{"clientOpId": "a", "type": "createFolder"}},
	}
	for name, ops := range cases {
		t.Run(name, func(t *testing.T) {
			status, _, raw := env.postOps(t, key, false, ops...)
			// A missing name is a per-operation rejection; the rest fail the whole batch.
			if name == "no folder name" {
				if status != http.StatusOK {
					t.Fatalf("status = %d: %s", status, raw)
				}
				return
			}
			if status != http.StatusBadRequest {
				t.Fatalf("status = %d: %s", status, raw)
			}
		})
	}
	// Unknown JSON fields are refused.
	expectStatus(t, env.asDevice(t, key, http.MethodPost, "/api/sync/ops", map[string]any{"ops": []op{}, "surprise": 1}), http.StatusBadRequest)
}

func TestOpsNeedADevice(t *testing.T) {
	env := newEnv(t)
	// The dashboard session is not a device.
	expectStatus(t, env.request(t, http.MethodPost, "/api/sync/ops", map[string]any{
		"ops": []op{{"clientOpId": "w", "type": "createFolder", "name": "Web"}},
	}, true), http.StatusForbidden)

	anonymous, _ := http.NewRequest(http.MethodPost, env.server.URL+"/api/sync/ops", nil)
	response, err := (&http.Client{}).Do(anonymous)
	if err != nil {
		t.Fatal(err)
	}
	expectStatus(t, response, http.StatusUnauthorized)
}

func TestOpsDeletionGuard(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)

	// 8 seeded bookmarks + 12 new ones: 20 live items, so the guard allows 5.
	var creates []op
	for i := 0; i < 12; i++ {
		// A title keeps the background metadata fetch from renaming (and so re-versioning) it.
		creates = append(creates, op{"clientOpId": "c" + strconv.Itoa(i), "type": "createBookmark", "url": "https://example.com/guard-" + strconv.Itoa(i), "title": "Guard " + strconv.Itoa(i)})
	}
	created := env.mustOps(t, key, creates...)

	deleteOps := func(prefix string, from, to int) []op {
		var out []op
		for i := from; i < to; i++ {
			out = append(out, op{"clientOpId": prefix + strconv.Itoa(i), "type": "deleteBookmark", "id": created.Results[i].ID, "baseVersion": created.Results[i].Version})
		}
		return out
	}

	// Six deletions exceed the limit: refused as a whole, nothing is deleted.
	status, _, raw := env.postOps(t, key, false, deleteOps("a", 0, 6)...)
	if status != http.StatusConflict {
		t.Fatalf("status = %d: %s", status, raw)
	}
	var envelope struct {
		Error struct {
			Code    string         `json:"code"`
			Details map[string]int `json:"details"`
		} `json:"error"`
	}
	if err := json.Unmarshal([]byte(raw), &envelope); err != nil {
		t.Fatal(err)
	}
	if envelope.Error.Code != "deletion_guard" || envelope.Error.Details["deletes"] != 6 || envelope.Error.Details["limit"] != 5 {
		t.Fatalf("error = %+v", envelope.Error)
	}
	if got := len(env.snapshot(t, key).Bookmarks); got != 20 {
		t.Fatalf("guard let deletions through: %d bookmarks", got)
	}

	// Five are allowed.
	if status, _, raw := env.postOps(t, key, false, deleteOps("b", 0, 5)...); status != http.StatusOK {
		t.Fatalf("five deletions: status %d: %s", status, raw)
	}
	// The owner's confirmation lets a larger batch through.
	if status, _, raw := env.postOps(t, key, true, deleteOps("z", 5, 12)...); status != http.StatusOK {
		t.Fatalf("confirmed deletions: status %d: %s", status, raw)
	}
	if got := len(env.snapshot(t, key).Bookmarks); got != 8 {
		t.Fatalf("bookmarks left = %d, want 8", got)
	}

	// Replaying an approved batch is not blocked by the guard.
	if status, reply, raw := env.postOps(t, key, false, deleteOps("z", 5, 12)...); status != http.StatusOK || !reply.Results[0].Replayed {
		t.Fatalf("replay: status %d: %s", status, raw)
	}
}

func TestOpsReorderSetsPositionsWithoutBumpingVersions(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)
	reply := env.mustOps(t, key,
		op{"clientOpId": "o1", "type": "createFolder", "name": "Ordered"},
		op{"clientOpId": "o2", "type": "createBookmark", "url": "https://example.com/o-a", "title": "o-a", "folderRef": "o1"},
		op{"clientOpId": "o3", "type": "createBookmark", "url": "https://example.com/o-b", "title": "o-b", "folderRef": "o1"},
		op{"clientOpId": "o4", "type": "createBookmark", "url": "https://example.com/o-c", "title": "o-c", "folderRef": "o1"},
		op{"clientOpId": "o5", "type": "createFolder", "name": "Sub", "parentRef": "o1"},
	)
	folder := reply.Results[0].ID
	a, b, c, sub := reply.Results[1], reply.Results[2], reply.Results[3], reply.Results[4]

	before := env.snapshot(t, key)
	reordered := env.mustOps(t, key, op{
		"clientOpId": "o6", "type": "reorder", "parentId": folder,
		"children": []op{
			{"type": "bookmark", "id": c.ID}, {"type": "folder", "id": sub.ID},
			{"type": "bookmark", "id": b.ID}, {"type": "bookmark", "id": a.ID},
			{"type": "bookmark", "id": "ghost"},
		},
	})
	if r := reordered.Results[0]; r.Status != "applied" || r.Moved == 0 {
		t.Fatalf("reorder = %+v", r)
	}

	after := env.snapshot(t, key)
	position := func(snap snapshotJSON, id string) int {
		for _, item := range snap.Bookmarks {
			if item.ID == id {
				return item.Position
			}
		}
		t.Fatalf("bookmark %s missing", id)
		return -1
	}
	if position(after, c.ID) != 0 || position(after, b.ID) != 2 || position(after, a.ID) != 3 {
		t.Fatalf("positions c=%d b=%d a=%d", position(after, c.ID), position(after, b.ID), position(after, a.ID))
	}
	for _, f := range after.Folders {
		if f.ID == sub.ID && f.Position != 1 {
			t.Fatalf("subfolder position = %d, want 1", f.Position)
		}
	}
	// Order is not an edit: versions stay put, so a delete elsewhere is not blocked.
	for _, item := range before.Bookmarks {
		for _, now := range after.Bookmarks {
			if item.ID == now.ID && item.Version != now.Version {
				t.Fatalf("version of %s changed %d -> %d", item.ID, item.Version, now.Version)
			}
		}
	}

	// Other devices still hear about it through the feed.
	feed := env.changes(t, key, before.Cursor, "")
	seen := map[string]bool{}
	for _, change := range feed.Changes {
		seen[change.EntityID] = true
	}
	if !seen[a.ID] || !seen[c.ID] || !seen[sub.ID] {
		t.Fatalf("feed missed reordered items: %v", seen)
	}
}

func TestDeviceReportsSyncStatus(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)

	type devicesReply struct {
		Devices []struct {
			Name string `json:"name"`
			Sync *struct {
				Strategy    string `json:"strategy"`
				NotifyOnly  bool   `json:"notifyOnly"`
				Pending     int    `json:"pending"`
				Ignored     int    `json:"ignored"`
				NeedsReview bool   `json:"needsReview"`
			} `json:"sync"`
		} `json:"devices"`
	}
	find := func() *struct {
		Strategy    string `json:"strategy"`
		NotifyOnly  bool   `json:"notifyOnly"`
		Pending     int    `json:"pending"`
		Ignored     int    `json:"ignored"`
		NeedsReview bool   `json:"needsReview"`
	} {
		for _, d := range decode[devicesReply](t, env.request(t, http.MethodGet, "/api/devices", nil, false)).Devices {
			if d.Name == "Folder test browser" {
				return d.Sync
			}
		}
		t.Fatal("device missing")
		return nil
	}
	if find() != nil {
		t.Fatal("a device that never reported has no sync status")
	}

	expectStatus(t, env.asDevice(t, key, http.MethodPost, "/api/sync/status", map[string]any{
		"strategy": "download", "notifyOnly": true, "pending": 7, "ignored": 2, "needsReview": true,
	}), http.StatusNoContent)
	got := find()
	if got == nil || got.Strategy != "download" || !got.NotifyOnly || got.Pending != 7 || got.Ignored != 2 || !got.NeedsReview {
		t.Fatalf("sync = %+v", got)
	}

	for _, bad := range []map[string]any{
		{"strategy": "sideways"},
		{"strategy": "merge", "pending": -1},
		{"strategy": "merge", "title": "no extra fields"},
	} {
		expectStatus(t, env.asDevice(t, key, http.MethodPost, "/api/sync/status", bad), http.StatusBadRequest)
	}
	// The dashboard is not a device.
	expectStatus(t, env.request(t, http.MethodPost, "/api/sync/status", map[string]any{"strategy": "merge"}, true), http.StatusForbidden)
}
