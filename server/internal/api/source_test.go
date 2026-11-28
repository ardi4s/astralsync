package api_test

import (
	"net/http"
	"testing"
)

type sourceBookmark struct {
	URL        string `json:"url"`
	DeviceID   string `json:"deviceId"`
	DeviceName string `json:"deviceName"`
}

func (e *testEnv) sources(t *testing.T) map[string]sourceBookmark {
	t.Helper()
	list := decode[struct {
		Bookmarks []sourceBookmark `json:"bookmarks"`
	}](t, e.request(t, http.MethodGet, "/api/bookmarks", nil, false))
	out := map[string]sourceBookmark{}
	for _, bookmark := range list.Bookmarks {
		out[bookmark.URL] = bookmark
	}
	return out
}

func TestBookmarksRememberTheBrowserTheyCameFrom(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)

	// A bookmark added in the dashboard has no browser.
	env.createBookmark(t, "https://dashboard.example.com/", "From the dashboard")

	// One pushed by a paired browser's sync names that browser.
	env.mustOps(t, key, op{
		"clientOpId": "c1", "type": "createBookmark", "url": "https://synced.example.com/", "title": "Synced",
	})

	// So does a quick save from the browser's own key.
	response := env.asDevice(t, key, http.MethodPost, "/api/bookmarks", map[string]string{"url": "https://quick.example.com/"})
	response.Body.Close()
	if response.StatusCode != http.StatusCreated {
		t.Fatalf("quick save status = %d", response.StatusCode)
	}

	got := env.sources(t)
	if bookmark := got["https://dashboard.example.com/"]; bookmark.DeviceID != "" || bookmark.DeviceName != "" {
		t.Errorf("dashboard bookmark has a source: %+v", bookmark)
	}
	for _, url := range []string{"https://synced.example.com/", "https://quick.example.com/"} {
		bookmark := got[url]
		if bookmark.DeviceID == "" || bookmark.DeviceName != "Folder test browser" {
			t.Errorf("%s source = %+v, want the paired browser", url, bookmark)
		}
	}

	// A bookmark that exists already keeps its first source.
	env.mustOps(t, key, op{"clientOpId": "c2", "type": "createBookmark", "url": "https://dashboard.example.com/"})
	if bookmark := env.sources(t)["https://dashboard.example.com/"]; bookmark.DeviceID != "" {
		t.Errorf("merge changed the source: %+v", bookmark)
	}
}
