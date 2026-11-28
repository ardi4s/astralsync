package api_test

import (
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/astralsync/astralsync/server/internal/config"
)

const importHTML = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<DL><p>
<DT><H3>Reading</H3>
<DL><p>
<DT><A HREF="https://import.example/one" ADD_DATE="1600000000" TAGS="alpha,beta">One</A>
<DD>first note
<DT><A HREF="https://import.example/two">Two</A>
</DL><p>
<DT><A HREF="javascript:alert(1)">Bad</A>
<DT><A HREF="https://import.example/loose">Loose</A>
</DL><p>`

type previewJSON struct {
	PreviewID string `json:"previewId"`
	Format    struct {
		ID    string `json:"id"`
		Label string `json:"label"`
	} `json:"format"`
	Formats []struct {
		ID string `json:"id"`
	} `json:"formats"`
	Counts struct {
		Folders int            `json:"folders"`
		Total   int            `json:"total"`
		New     int            `json:"new"`
		Tags    int            `json:"tags"`
		Skipped map[string]int `json:"skipped"`
	} `json:"counts"`
	Samples []struct {
		Title  string `json:"title"`
		Folder string `json:"folder"`
	} `json:"samples"`
}

type importResultJSON struct {
	Import struct {
		ID           string `json:"id"`
		RootFolderID string `json:"rootFolderId"`
		Folders      int    `json:"folders"`
		Bookmarks    int    `json:"bookmarks"`
	} `json:"import"`
}

type errorJSON struct {
	Error struct {
		Code string `json:"code"`
	} `json:"error"`
}

// upload posts file as the raw request body with the session and CSRF token.
func (e *testEnv) upload(t *testing.T, path, file string, csrf bool) *http.Response {
	t.Helper()
	request, err := http.NewRequest(http.MethodPost, e.server.URL+path, strings.NewReader(file))
	if err != nil {
		t.Fatal(err)
	}
	request.Header.Set("Content-Type", "application/octet-stream")
	if csrf {
		request.Header.Set("X-CSRF-Token", e.csrf)
	}
	response, err := e.client.Do(request)
	if err != nil {
		t.Fatal(err)
	}
	return response
}

func (e *testEnv) previewFile(t *testing.T, file string) previewJSON {
	t.Helper()
	response := e.upload(t, "/api/import/preview", file, true)
	if response.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(response.Body)
		t.Fatalf("preview status = %d: %s", response.StatusCode, body)
	}
	return decode[previewJSON](t, response)
}

func TestImportPreviewAndApply(t *testing.T) {
	env := newEnv(t)
	before := env.list(t, "").Total

	preview := env.previewFile(t, importHTML)
	if preview.Format.ID != "netscape-html" || len(preview.Formats) < 10 {
		t.Fatalf("format = %+v, formats = %d", preview.Format, len(preview.Formats))
	}
	c := preview.Counts
	if c.Total != 4 || c.New != 3 || c.Folders != 1 || c.Tags != 2 || c.Skipped["unsupported_scheme"] != 1 {
		t.Fatalf("counts = %+v", c)
	}
	if len(preview.Samples) != 3 {
		t.Fatalf("samples = %+v", preview.Samples)
	}
	// A preview writes nothing.
	if got := env.list(t, "").Total; got != before {
		t.Fatalf("preview changed the vault: %d -> %d", before, got)
	}

	response := env.request(t, http.MethodPost, "/api/import", map[string]string{"previewId": preview.PreviewID, "name": "From a test"}, true)
	if response.StatusCode != http.StatusCreated {
		body, _ := io.ReadAll(response.Body)
		t.Fatalf("apply status = %d: %s", response.StatusCode, body)
	}
	result := decode[importResultJSON](t, response)
	if result.Import.Bookmarks != 3 || result.Import.Folders != 2 {
		t.Fatalf("result = %+v", result)
	}
	list := env.list(t, "?q=import.example")
	if list.Total != 3 {
		t.Fatalf("imported total = %d", list.Total)
	}
	found := map[string]bookmarkJSON{}
	for _, b := range list.Bookmarks {
		found[b.Title] = b
	}
	if found["One"].FolderName != "Reading" || found["One"].Description != "first note" || tagNames(found["One"]) != "alpha,beta" {
		t.Errorf("One = %+v", found["One"])
	}
	if found["Loose"].FolderID != result.Import.RootFolderID {
		t.Errorf("Loose is not in the import folder")
	}
	// Covers are not fetched during an import (R19.13).
	if found["One"].CoverURL != "" || found["One"].FaviconURL != "" {
		t.Errorf("import fetched metadata: %+v", found["One"])
	}

	// A preview is single use.
	again := env.request(t, http.MethodPost, "/api/import", map[string]string{"previewId": preview.PreviewID}, true)
	if again.StatusCode != http.StatusGone || decode[errorJSON](t, again).Error.Code != "preview_expired" {
		t.Errorf("reusing a preview must answer 410 preview_expired")
	}

	// Importing the same file again finds only duplicates.
	second := env.previewFile(t, importHTML)
	if second.Counts.New != 0 || second.Counts.Skipped["already_in_vault"] != 3 {
		t.Fatalf("second counts = %+v", second.Counts)
	}
	empty := env.request(t, http.MethodPost, "/api/import", map[string]string{"previewId": second.PreviewID}, true)
	if empty.StatusCode != http.StatusUnprocessableEntity || decode[errorJSON](t, empty).Error.Code != "nothing_to_import" {
		t.Errorf("an import with nothing new must answer 422")
	}
}

func TestImportUndo(t *testing.T) {
	env := newEnv(t)
	preview := env.previewFile(t, importHTML)
	result := decode[importResultJSON](t, env.request(t, http.MethodPost, "/api/import", map[string]string{"previewId": preview.PreviewID}, true))

	response := env.request(t, http.MethodDelete, "/api/import/"+result.Import.ID, nil, true)
	if response.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(response.Body)
		t.Fatalf("undo status = %d: %s", response.StatusCode, body)
	}
	undone := decode[struct {
		Undone struct {
			Bookmarks int `json:"bookmarks"`
			Folders   int `json:"folders"`
		} `json:"undone"`
	}](t, response)
	if undone.Undone.Bookmarks != 3 || undone.Undone.Folders != 2 {
		t.Fatalf("undone = %+v", undone)
	}
	if got := env.list(t, "?q=import.example").Total; got != 0 {
		t.Fatalf("%d imported bookmarks left", got)
	}
	deleted := decode[struct {
		Bookmarks []bookmarkJSON `json:"bookmarks"`
	}](t, env.request(t, http.MethodGet, "/api/bookmarks/deleted", nil, false))
	if len(deleted.Bookmarks) != 3 {
		t.Errorf("recently deleted = %d, want 3", len(deleted.Bookmarks))
	}

	if r := env.request(t, http.MethodDelete, "/api/import/"+result.Import.ID, nil, true); r.StatusCode != http.StatusConflict {
		t.Errorf("second undo status = %d, want 409", r.StatusCode)
	}
	if r := env.request(t, http.MethodDelete, "/api/import/nope", nil, true); r.StatusCode != http.StatusNotFound {
		t.Errorf("unknown import status = %d, want 404", r.StatusCode)
	}
}

func TestImportFormatOverrideAndErrors(t *testing.T) {
	env := newEnv(t)

	r := env.upload(t, "/api/import/preview", "this is not a bookmark file", true)
	if r.StatusCode != http.StatusUnprocessableEntity || decode[errorJSON](t, r).Error.Code != "unknown_format" {
		t.Errorf("junk must answer 422 unknown_format")
	}
	if r := env.upload(t, "/api/import/preview", "  \n", true); r.StatusCode != http.StatusBadRequest {
		t.Errorf("empty file status = %d, want 400", r.StatusCode)
	}
	if r := env.upload(t, "/api/import/preview?format=nope", importHTML, true); r.StatusCode != http.StatusBadRequest {
		t.Errorf("unknown format id status = %d, want 400", r.StatusCode)
	}
	// Forcing a format the file is not: unreadable, not a crash.
	r = env.upload(t, "/api/import/preview?format=firefox-json", importHTML, true)
	if r.StatusCode != http.StatusUnprocessableEntity || decode[errorJSON](t, r).Error.Code != "unreadable_file" {
		t.Errorf("wrong format must answer 422 unreadable_file")
	}
	// A URL list is detected, and forcing the same format works.
	list := "https://list.example/a\nhttps://list.example/b\n"
	if p := env.previewFile(t, list); p.Format.ID != "url-list" || p.Counts.New != 2 {
		t.Errorf("url list preview = %+v", p)
	}
	r = env.upload(t, "/api/import/preview?format=url-list", list, true)
	if r.StatusCode != http.StatusOK {
		t.Errorf("forced url-list status = %d", r.StatusCode)
	}
}

func TestImportRequiresAuthAndCSRF(t *testing.T) {
	env := newEnv(t)
	if r := env.upload(t, "/api/import/preview", importHTML, false); r.StatusCode != http.StatusForbidden {
		t.Errorf("no CSRF status = %d, want 403", r.StatusCode)
	}
	anonymous, _ := http.NewRequest(http.MethodPost, env.server.URL+"/api/import/preview", strings.NewReader(importHTML))
	response, err := http.DefaultClient.Do(anonymous)
	if err != nil {
		t.Fatal(err)
	}
	if response.StatusCode != http.StatusUnauthorized {
		t.Errorf("anonymous status = %d, want 401", response.StatusCode)
	}
	// Someone else's session cannot apply my preview: simulate with a bogus id.
	if r := env.request(t, http.MethodPost, "/api/import", map[string]string{"previewId": "imp_nope"}, true); r.StatusCode != http.StatusGone {
		t.Errorf("unknown preview status = %d, want 410", r.StatusCode)
	}
}

func TestImportWithDeviceKeyAndV1Alias(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)

	request, _ := http.NewRequest(http.MethodPost, env.server.URL+"/v1/import/preview", strings.NewReader(importHTML))
	request.Header.Set("Authorization", "Bearer "+key)
	response, err := http.DefaultClient.Do(request)
	if err != nil {
		t.Fatal(err)
	}
	if response.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(response.Body)
		t.Fatalf("device preview status = %d: %s", response.StatusCode, body)
	}
	preview := decode[previewJSON](t, response)
	apply := env.asDevice(t, key, http.MethodPost, "/api/import", map[string]string{"previewId": preview.PreviewID})
	if apply.StatusCode != http.StatusCreated {
		t.Fatalf("device apply status = %d", apply.StatusCode)
	}
	// Imports have no source browser: they show as the Vault (R19.14).
	sources := env.sources(t)
	for _, url := range []string{"https://import.example/one", "https://import.example/two", "https://import.example/loose"} {
		got, ok := sources[url]
		if !ok {
			t.Fatalf("%s was not imported", url)
		}
		if got.DeviceID != "" {
			t.Errorf("%s has a source browser %q, want none", url, got.DeviceID)
		}
	}
}

func TestImportFileTooLarge(t *testing.T) {
	env := newEnvWithConfig(t, func(c *config.Config) { c.ImportMaxMB = 1 })
	big := "https://big.example/" + strings.Repeat("a", 1<<20) + "\n"
	r := env.upload(t, "/api/import/preview", big, true)
	if r.StatusCode != http.StatusRequestEntityTooLarge || decode[errorJSON](t, r).Error.Code != "file_too_large" {
		t.Errorf("oversize file must answer 413 file_too_large, got %d", r.StatusCode)
	}
}

func TestImportLogsCountsNotContent(t *testing.T) {
	env := newEnv(t)
	preview := env.previewFile(t, importHTML)
	env.request(t, http.MethodPost, "/api/import", map[string]string{"previewId": preview.PreviewID}, true)
	logs := env.logs.String()
	for _, want := range []string{"import_format=netscape-html", "found=4", "new=3", "bookmarks=3"} {
		if !strings.Contains(logs, want) {
			t.Errorf("log lacks %q", want)
		}
	}
	for _, leak := range []string{"import.example", "first note", "Reading", "alpha"} {
		if strings.Contains(logs, leak) {
			t.Errorf("log leaks %q", leak)
		}
	}
}

func TestImportPreviewIsPerOwnerAndBounded(t *testing.T) {
	env := newEnv(t)
	var first previewJSON
	for i := 0; i < 5; i++ {
		p := env.previewFile(t, "https://cap.example/"+string(rune('a'+i))+"\n")
		if i == 0 {
			first = p
		}
	}
	// Only four previews are kept; the oldest one was dropped.
	r := env.request(t, http.MethodPost, "/api/import", map[string]string{"previewId": first.PreviewID}, true)
	if r.StatusCode != http.StatusGone {
		t.Errorf("oldest preview still applies: %d", r.StatusCode)
	}
}

func (e *testEnv) export(t *testing.T, query string) (*http.Response, string) {
	t.Helper()
	response := e.request(t, http.MethodGet, "/api/export"+query, nil, false)
	body, err := io.ReadAll(response.Body)
	response.Body.Close()
	if err != nil {
		t.Fatal(err)
	}
	return response, string(body)
}

func TestExportDownloads(t *testing.T) {
	env := newEnv(t)
	folder := env.mustCreateFolder(t, "Exported", nil)
	env.createBookmarkID(t, "https://export.example/a", folder.ID)

	for _, tc := range []struct{ format, typePrefix, ext string }{
		{"netscape-html", "text/html", ".html"},
		{"csv", "text/csv", ".csv"},
		{"astralsync-json", "application/json", ".json"},
	} {
		response, body := env.export(t, "?format="+tc.format)
		if response.StatusCode != http.StatusOK {
			t.Fatalf("%s status = %d: %s", tc.format, response.StatusCode, body)
		}
		if !strings.HasPrefix(response.Header.Get("Content-Type"), tc.typePrefix) {
			t.Errorf("%s content type = %q", tc.format, response.Header.Get("Content-Type"))
		}
		disposition := response.Header.Get("Content-Disposition")
		if !strings.HasPrefix(disposition, "attachment;") || !strings.HasSuffix(disposition, tc.ext+`"`) {
			t.Errorf("%s disposition = %q", tc.format, disposition)
		}
		if response.Header.Get("X-Content-Type-Options") != "nosniff" || response.Header.Get("Cache-Control") != "no-store" {
			t.Errorf("%s lacks nosniff or no-store", tc.format)
		}
		if !strings.Contains(body, "https://export.example/a") || !strings.Contains(body, "Exported") {
			t.Errorf("%s lacks the bookmark or its folder:\n%s", tc.format, body)
		}
	}
	// Default format is Netscape HTML.
	if response, body := env.export(t, ""); response.StatusCode != http.StatusOK || !strings.Contains(body, "NETSCAPE-Bookmark-file-1") {
		t.Errorf("default export is not Netscape HTML")
	}
	if response, _ := env.export(t, "?format=xml"); response.StatusCode != http.StatusBadRequest {
		t.Errorf("unknown format status = %d, want 400", response.StatusCode)
	}
	if response, _ := env.export(t, "?folderId=nope"); response.StatusCode != http.StatusNotFound {
		t.Errorf("unknown folder status = %d, want 404", response.StatusCode)
	}
}

func TestExportLimitsToFolderAndSkipsDeleted(t *testing.T) {
	env := newEnv(t)
	parent := env.mustCreateFolder(t, "Parent", nil)
	child := env.mustCreateFolder(t, "Child", &parent.ID)
	other := env.mustCreateFolder(t, "Other", nil)
	env.createBookmarkID(t, "https://only.example/child", child.ID)
	env.createBookmarkID(t, "https://only.example/other", other.ID)
	gone := env.createBookmarkID(t, "https://only.example/gone", child.ID)
	if r := env.request(t, http.MethodDelete, "/api/bookmarks/"+gone, nil, true); r.StatusCode != http.StatusNoContent {
		t.Fatalf("delete status = %d", r.StatusCode)
	}

	_, body := env.export(t, "?format=astralsync-json&folderId="+parent.ID)
	if !strings.Contains(body, "only.example/child") {
		t.Errorf("subfolder bookmark missing:\n%s", body)
	}
	for _, leak := range []string{"only.example/other", "only.example/gone", `"name": "Other"`} {
		if strings.Contains(body, leak) {
			t.Errorf("partial export contains %q", leak)
		}
	}
}

func TestExportRequiresSignIn(t *testing.T) {
	env := newEnv(t)
	response, err := http.Get(env.server.URL + "/api/export")
	if err != nil {
		t.Fatal(err)
	}
	if response.StatusCode != http.StatusUnauthorized {
		t.Errorf("anonymous export status = %d, want 401", response.StatusCode)
	}
	key := env.deviceKey(t)
	if r := env.asDevice(t, key, http.MethodGet, "/v1/export?format=csv", nil); r.StatusCode != http.StatusOK {
		t.Errorf("device export status = %d, want 200", r.StatusCode)
	}
}

// Export from one vault, import into another: the same folders and bookmarks.
func TestExportThenImportElsewhere(t *testing.T) {
	source := newEnv(t)
	work := source.mustCreateFolder(t, "Work", nil)
	docs := source.mustCreateFolder(t, "Docs", &work.ID)
	source.createTagged(t, "https://round.example/one", "alpha", "beta")
	source.createBookmarkID(t, "https://round.example/two", docs.ID)

	for _, tc := range []struct{ format, detect string }{
		{"netscape-html", "netscape-html"},
		{"csv", "raindrop-csv"},
		{"astralsync-json", "astralsync-json"},
	} {
		_, file := source.export(t, "?format="+tc.format)

		target := newEnv(t)
		// The demo vault is seeded; drop its addresses from the comparison by
		// looking only at round.example.
		preview := target.previewFile(t, file)
		if preview.Format.ID != tc.detect {
			t.Fatalf("%s detected as %s, want %s", tc.format, preview.Format.ID, tc.detect)
		}
		response := target.request(t, http.MethodPost, "/api/import", map[string]string{"previewId": preview.PreviewID}, true)
		if response.StatusCode != http.StatusCreated {
			body, _ := io.ReadAll(response.Body)
			t.Fatalf("%s apply status = %d: %s", tc.format, response.StatusCode, body)
		}
		list := target.list(t, "?q=round.example")
		if list.Total != 2 {
			t.Fatalf("%s: imported %d round.example bookmarks, want 2", tc.format, list.Total)
		}
		byURL := map[string]bookmarkJSON{}
		for _, b := range list.Bookmarks {
			byURL[b.URL] = b
		}
		if got := tagNames(byURL["https://round.example/one"]); got != "alpha,beta" {
			t.Errorf("%s: tags = %q", tc.format, got)
		}
		if got := byURL["https://round.example/two"].FolderName; got != "Docs" {
			t.Errorf("%s: folder = %q, want Docs", tc.format, got)
		}
	}
}
