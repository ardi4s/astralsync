package api_test

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"strconv"
	"testing"
)

type folderJSON struct {
	ID         string  `json:"id"`
	Name       string  `json:"name"`
	ParentID   *string `json:"parentId"`
	SystemKind string  `json:"systemKind"`
	Position   int     `json:"position"`
	Version    int     `json:"version"`
	Count      int     `json:"count"`
}

func (e *testEnv) folders(t *testing.T) []folderJSON {
	t.Helper()
	out := decode[struct {
		Folders []folderJSON `json:"folders"`
	}](t, e.request(t, http.MethodGet, "/api/folders", nil, false))
	return out.Folders
}

func (e *testEnv) folderByKind(t *testing.T, kind string) folderJSON {
	t.Helper()
	for _, f := range e.folders(t) {
		if f.SystemKind == kind {
			return f
		}
	}
	t.Fatalf("no %s folder", kind)
	return folderJSON{}
}

func (e *testEnv) folderByID(t *testing.T, id string) (folderJSON, bool) {
	t.Helper()
	for _, f := range e.folders(t) {
		if f.ID == id {
			return f, true
		}
	}
	return folderJSON{}, false
}

func (e *testEnv) mustCreateFolder(t *testing.T, name string, parent *string) folderJSON {
	t.Helper()
	body := map[string]any{"name": name}
	if parent != nil {
		body["parentId"] = *parent
	}
	response := e.request(t, http.MethodPost, "/api/folders", body, true)
	if response.StatusCode != http.StatusCreated {
		payload, _ := io.ReadAll(response.Body)
		t.Fatalf("create folder %q status %d: %s", name, response.StatusCode, payload)
	}
	return decode[struct {
		Folder folderJSON `json:"folder"`
	}](t, response).Folder
}

func expectStatus(t *testing.T, response *http.Response, want int) {
	t.Helper()
	defer response.Body.Close()
	if response.StatusCode != want {
		payload, _ := io.ReadAll(response.Body)
		t.Fatalf("status = %d, want %d: %s", response.StatusCode, want, payload)
	}
}

// deviceKey pairs a new device and returns its bearer key.
func (e *testEnv) deviceKey(t *testing.T) string {
	t.Helper()
	code := decode[struct {
		Code string `json:"code"`
	}](t, e.request(t, http.MethodPost, "/api/devices/pairing-code", map[string]string{}, true))
	pair := decode[struct {
		APIKey string `json:"apiKey"`
	}](t, e.request(t, http.MethodPost, "/api/devices/pair", map[string]string{
		"code": code.Code, "name": "Folder test browser", "browser": "Chrome", "platform": "Linux",
	}, false))
	if pair.APIKey == "" {
		t.Fatal("no api key")
	}
	return pair.APIKey
}

func (e *testEnv) asDevice(t *testing.T, key, method, path string, body any) *http.Response {
	t.Helper()
	var reader io.Reader
	if body != nil {
		payload, err := json.Marshal(body)
		if err != nil {
			t.Fatal(err)
		}
		reader = bytes.NewReader(payload)
	}
	request, err := http.NewRequest(method, e.server.URL+path, reader)
	if err != nil {
		t.Fatal(err)
	}
	if body != nil {
		request.Header.Set("Content-Type", "application/json")
	}
	request.Header.Set("Authorization", "Bearer "+key)
	response, err := (&http.Client{}).Do(request)
	if err != nil {
		t.Fatal(err)
	}
	return response
}

func TestFolderCreateRenameMove(t *testing.T) {
	env := newEnv(t)

	reading := env.mustCreateFolder(t, "Reading", nil)
	if reading.ParentID != nil || reading.SystemKind != "custom" || reading.Version != 1 {
		t.Fatalf("reading = %+v", reading)
	}
	golang := env.mustCreateFolder(t, "Go", &reading.ID)
	if golang.ParentID == nil || *golang.ParentID != reading.ID {
		t.Fatalf("go parent = %v", golang.ParentID)
	}

	// Rename bumps the version.
	response := env.request(t, http.MethodPatch, "/api/folders/"+golang.ID, map[string]any{"name": "Golang"}, true)
	renamed := decode[struct {
		Folder folderJSON `json:"folder"`
	}](t, response).Folder
	if renamed.Name != "Golang" || renamed.Version != 2 {
		t.Fatalf("renamed = %+v", renamed)
	}

	// A request that changes nothing keeps the version.
	response = env.request(t, http.MethodPatch, "/api/folders/"+golang.ID, map[string]any{"name": "Golang"}, true)
	same := decode[struct {
		Folder folderJSON `json:"folder"`
	}](t, response).Folder
	if same.Version != 2 {
		t.Fatalf("no-op bumped version to %d", same.Version)
	}

	// Move to the top level with "", then back under Reading.
	response = env.request(t, http.MethodPatch, "/api/folders/"+golang.ID, map[string]any{"parentId": ""}, true)
	top := decode[struct {
		Folder folderJSON `json:"folder"`
	}](t, response).Folder
	if top.ParentID != nil {
		t.Fatalf("expected top level, got %v", top.ParentID)
	}
	response = env.request(t, http.MethodPatch, "/api/folders/"+golang.ID, map[string]any{"parentId": reading.ID}, true)
	back := decode[struct {
		Folder folderJSON `json:"folder"`
	}](t, response).Folder
	if back.ParentID == nil || *back.ParentID != reading.ID {
		t.Fatalf("expected under reading, got %v", back.ParentID)
	}
}

func TestFolderRulesRejectBadChanges(t *testing.T) {
	env := newEnv(t)
	reading := env.mustCreateFolder(t, "Reading", nil)
	child := env.mustCreateFolder(t, "Child", &reading.ID)
	grandchild := env.mustCreateFolder(t, "Grandchild", &child.ID)

	cases := []struct {
		name   string
		method string
		path   string
		body   any
		want   int
	}{
		{"duplicate name, case-insensitive", http.MethodPost, "/api/folders", map[string]any{"name": "reading"}, http.StatusConflict},
		{"empty name", http.MethodPost, "/api/folders", map[string]any{"name": "   "}, http.StatusBadRequest},
		{"control characters", http.MethodPost, "/api/folders", map[string]any{"name": "bad\nname"}, http.StatusBadRequest},
		{"unknown parent", http.MethodPost, "/api/folders", map[string]any{"name": "X", "parentId": "nope"}, http.StatusNotFound},
		{"move into itself", http.MethodPatch, "/api/folders/" + reading.ID, map[string]any{"parentId": reading.ID}, http.StatusBadRequest},
		{"move into own descendant", http.MethodPatch, "/api/folders/" + reading.ID, map[string]any{"parentId": grandchild.ID}, http.StatusBadRequest},
		{"negative position", http.MethodPatch, "/api/folders/" + child.ID, map[string]any{"position": -1}, http.StatusBadRequest},
		{"unknown folder", http.MethodPatch, "/api/folders/nope", map[string]any{"name": "X"}, http.StatusNotFound},
		{"unknown field", http.MethodPatch, "/api/folders/" + child.ID, map[string]any{"colour": "red"}, http.StatusBadRequest},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			expectStatus(t, env.request(t, tc.method, tc.path, tc.body, true), tc.want)
		})
	}

	// Duplicate when renaming onto a sibling.
	sibling := env.mustCreateFolder(t, "Sibling", &reading.ID)
	expectStatus(t, env.request(t, http.MethodPatch, "/api/folders/"+sibling.ID, map[string]any{"name": "CHILD"}, true), http.StatusConflict)

	// The same name is fine under a different parent.
	env.mustCreateFolder(t, "Child", nil)
}

func TestFolderDepthLimit(t *testing.T) {
	env := newEnv(t)
	var parent *string
	for level := 1; level <= 8; level++ {
		folder := env.mustCreateFolder(t, "level-"+strconv.Itoa(level), parent)
		parent = &folder.ID
	}
	expectStatus(t, env.request(t, http.MethodPost, "/api/folders", map[string]any{"name": "level-9", "parentId": *parent}, true), http.StatusBadRequest)

	// Moving a deep subtree below a deep parent is refused as well.
	deep := env.mustCreateFolder(t, "deep-a", nil)
	cur := deep
	for i := 0; i < 3; i++ {
		cur = env.mustCreateFolder(t, "deep-"+strconv.Itoa(i), &cur.ID) // a chain four levels tall
	}
	expectStatus(t, env.request(t, http.MethodPatch, "/api/folders/"+deep.ID, map[string]any{"parentId": *parent}, true), http.StatusBadRequest)
}

func TestSystemFoldersAreProtected(t *testing.T) {
	env := newEnv(t)
	inbox := env.folderByKind(t, "inbox")

	expectStatus(t, env.request(t, http.MethodDelete, "/api/folders/"+inbox.ID, nil, true), http.StatusUnprocessableEntity)
	expectStatus(t, env.request(t, http.MethodPatch, "/api/folders/"+inbox.ID, map[string]any{"name": "Elsewhere"}, true), http.StatusUnprocessableEntity)

	other := env.mustCreateFolder(t, "Target", nil)
	expectStatus(t, env.request(t, http.MethodPatch, "/api/folders/"+inbox.ID, map[string]any{"parentId": other.ID}, true), http.StatusUnprocessableEntity)

	// A subfolder of a system folder is allowed.
	env.mustCreateFolder(t, "Triage", &inbox.ID)
}

func TestFolderMutationsNeedCSRFButDevicesDoNot(t *testing.T) {
	env := newEnv(t)

	expectStatus(t, env.request(t, http.MethodPost, "/api/folders", map[string]any{"name": "NoCSRF"}, false), http.StatusForbidden)

	anonymous, err := http.NewRequest(http.MethodPost, env.server.URL+"/api/folders", bytes.NewReader([]byte(`{"name":"Anon"}`)))
	if err != nil {
		t.Fatal(err)
	}
	anonymous.Header.Set("Content-Type", "application/json")
	response, err := (&http.Client{}).Do(anonymous)
	if err != nil {
		t.Fatal(err)
	}
	expectStatus(t, response, http.StatusUnauthorized)

	key := env.deviceKey(t)
	created := env.asDevice(t, key, http.MethodPost, "/api/folders", map[string]any{"name": "From device"})
	expectStatus(t, created, http.StatusCreated)

	// The /v1 alias serves the same handlers.
	expectStatus(t, env.request(t, http.MethodPost, "/v1/folders", map[string]any{"name": "Via v1"}, true), http.StatusCreated)
}

func TestDeleteFolderMovesContentsToInbox(t *testing.T) {
	env := newEnv(t)
	inbox := env.folderByKind(t, "inbox")

	reading := env.mustCreateFolder(t, "Reading", nil)
	sub := env.mustCreateFolder(t, "Later", &reading.ID)
	// An Inbox folder with the same name forces a rename on the way in.
	env.mustCreateFolder(t, "Later", &inbox.ID)

	created := decode[struct {
		Bookmark struct {
			ID string `json:"id"`
		} `json:"bookmark"`
	}](t, env.request(t, http.MethodPost, "/api/bookmarks", map[string]any{
		"url": "https://example.com/folder-delete", "title": "Folder delete", "folderId": reading.ID,
	}, true))

	expectStatus(t, env.request(t, http.MethodDelete, "/api/folders/"+reading.ID, nil, true), http.StatusNoContent)

	if _, ok := env.folderByID(t, reading.ID); ok {
		t.Fatal("deleted folder is still listed")
	}
	moved, ok := env.folderByID(t, sub.ID)
	if !ok || moved.ParentID == nil || *moved.ParentID != inbox.ID || moved.Name != "Later (2)" {
		t.Fatalf("subfolder = %+v ok=%v", moved, ok)
	}

	got := decode[struct {
		Bookmark struct {
			FolderID string `json:"folderId"`
			Version  int    `json:"version"`
		} `json:"bookmark"`
	}](t, env.request(t, http.MethodGet, "/api/bookmarks/"+created.Bookmark.ID, nil, false))
	bookmark := got.Bookmark
	// The move bumps the version; metadata enrichment may add another bump.
	if bookmark.FolderID != inbox.ID || bookmark.Version < 2 {
		t.Fatalf("bookmark = %+v", bookmark)
	}

	expectStatus(t, env.request(t, http.MethodDelete, "/api/folders/"+reading.ID, nil, true), http.StatusNotFound)
}

func TestCascadeDeleteRemovesSubtreeAndLogsChanges(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)

	reading := env.mustCreateFolder(t, "Reading", nil)
	sub := env.mustCreateFolder(t, "Deep", &reading.ID)
	created := decode[struct {
		Bookmark struct {
			ID string `json:"id"`
		} `json:"bookmark"`
	}](t, env.request(t, http.MethodPost, "/api/bookmarks", map[string]any{
		"url": "https://example.com/cascade", "title": "Cascade", "folderId": sub.ID,
	}, true))

	before := decode[struct {
		Cursor int64 `json:"cursor"`
	}](t, env.asDevice(t, key, http.MethodGet, "/api/sync/snapshot", nil))

	expectStatus(t, env.asDevice(t, key, http.MethodDelete, "/api/folders/"+reading.ID+"?cascade=true", nil), http.StatusNoContent)

	for _, id := range []string{reading.ID, sub.ID} {
		if _, ok := env.folderByID(t, id); ok {
			t.Fatalf("folder %s still listed", id)
		}
	}
	expectStatus(t, env.request(t, http.MethodGet, "/api/bookmarks/"+created.Bookmark.ID, nil, false), http.StatusNotFound)

	after := decode[struct {
		Cursor int64 `json:"cursor"`
	}](t, env.asDevice(t, key, http.MethodGet, "/api/sync/snapshot", nil))
	// One bookmark delete and two folder deletes.
	if after.Cursor-before.Cursor != 3 {
		t.Fatalf("cursor moved by %d, want 3", after.Cursor-before.Cursor)
	}
}

func TestFolderPositionDefaultsToEnd(t *testing.T) {
	env := newEnv(t)
	parent := env.mustCreateFolder(t, "Ordered", nil)
	first := env.mustCreateFolder(t, "A", &parent.ID)
	second := env.mustCreateFolder(t, "B", &parent.ID)
	if second.Position <= first.Position {
		t.Fatalf("positions %d then %d", first.Position, second.Position)
	}
}
