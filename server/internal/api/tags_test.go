package api_test

import (
	"net/http"
	"sort"
	"strings"
	"testing"
)

type tagCountsJSON struct {
	Tags []struct {
		Name  string `json:"name"`
		Count int    `json:"count"`
	} `json:"tags"`
}

func tagNames(b bookmarkJSON) string {
	names := []string{}
	for _, tag := range b.Tags {
		names = append(names, tag.Name)
	}
	sort.Strings(names)
	return strings.Join(names, ",")
}

func (e *testEnv) createTagged(t *testing.T, url string, tags ...string) (bookmarkJSON, int) {
	t.Helper()
	list := []map[string]string{}
	for _, name := range tags {
		list = append(list, map[string]string{"name": name})
	}
	response := e.request(t, http.MethodPost, "/api/bookmarks", map[string]any{"url": url, "title": "T " + url, "tags": list}, true)
	status := response.StatusCode
	return decode[bookmarkEnvelope](t, response).Bookmark, status
}

func TestCreateBookmarkWithTags(t *testing.T) {
	env := newEnv(t)
	created, status := env.createTagged(t, "https://example.com/tagged", "design", " tools ", "")
	if status != http.StatusCreated {
		t.Fatalf("status = %d", status)
	}
	if got := tagNames(created); got != "design,tools" {
		t.Fatalf("tags = %q, want design,tools (trimmed, blank dropped)", got)
	}
	for _, tag := range created.Tags {
		if tag.Source != "manual" {
			t.Fatalf("source = %q, want manual", tag.Source)
		}
	}
}

func TestSavingAgainAddsTagsAndKeepsOld(t *testing.T) {
	env := newEnv(t)
	first, _ := env.createTagged(t, "https://example.com/again", "design")
	again, status := env.createTagged(t, "https://example.com/again#frag", "reading", "design")
	if status != http.StatusOK {
		t.Fatalf("duplicate save status = %d, want 200", status)
	}
	if again.ID != first.ID {
		t.Fatalf("duplicate created a new bookmark")
	}
	if got := tagNames(again); got != "design,reading" {
		t.Fatalf("tags = %q, want design,reading", got)
	}
	if again.Version <= first.Version {
		t.Fatalf("version %d did not move after a tag was added (was %d)", again.Version, first.Version)
	}

	// Saving again with nothing new changes nothing.
	same, _ := env.createTagged(t, "https://example.com/again", "design")
	if same.Version != again.Version {
		t.Fatalf("version moved without a new tag: %d -> %d", again.Version, same.Version)
	}
}

func TestCreateBookmarkTagLimits(t *testing.T) {
	env := newEnv(t)
	many := make([]string, 51)
	for i := range many {
		many[i] = "t" + strings.Repeat("x", i%5) + string(rune('a'+i%26))
	}
	if _, status := env.createTagged(t, "https://example.com/many", many...); status != http.StatusBadRequest {
		t.Fatalf("51 tags status = %d, want 400", status)
	}
	if _, status := env.createTagged(t, "https://example.com/long", strings.Repeat("a", 65)); status != http.StatusBadRequest {
		t.Fatalf("65-char tag status = %d, want 400", status)
	}
	// Nothing was saved by a refused request.
	for _, b := range env.list(t, "").Bookmarks {
		if strings.HasPrefix(b.URL, "https://example.com/many") || strings.HasPrefix(b.URL, "https://example.com/long") {
			t.Fatalf("refused request saved %s", b.URL)
		}
	}
}

func (e *testEnv) tagCounts(t *testing.T) map[string]int {
	t.Helper()
	counts := decode[tagCountsJSON](t, e.request(t, http.MethodGet, "/api/tags", nil, false))
	out := map[string]int{}
	for i, tag := range counts.Tags {
		out[tag.Name] = tag.Count
		if i > 0 {
			prev := counts.Tags[i-1]
			if prev.Count < tag.Count || (prev.Count == tag.Count && strings.ToLower(prev.Name) > strings.ToLower(tag.Name)) {
				t.Fatalf("not ordered by count then name: %+v", counts.Tags)
			}
		}
	}
	return out
}

func TestListTagsAndFilterByTag(t *testing.T) {
	env := newEnv(t)
	// The seed carries tags of its own; compare against where it starts.
	before := env.tagCounts(t)
	seededDesign := len(env.list(t, "?tag=design").Bookmarks)

	a, _ := env.createTagged(t, "https://example.com/a", "design", "zz-tools")
	env.createTagged(t, "https://example.com/b", "design")
	env.createTagged(t, "https://example.com/c", "zz-reading")

	after := env.tagCounts(t)
	if after["design"] != before["design"]+2 || after["zz-tools"] != 1 || after["zz-reading"] != 1 {
		t.Fatalf("counts before %v after %v", before, after)
	}

	filtered := env.list(t, "?tag=DESIGN").Bookmarks
	if len(filtered) != seededDesign+2 {
		t.Fatalf("?tag=DESIGN returned %d, want %d", len(filtered), seededDesign+2)
	}
	for _, b := range filtered {
		if !strings.Contains(","+tagNames(b)+",", ",design,") {
			t.Fatalf("?tag=design returned %s with tags %q", b.URL, tagNames(b))
		}
	}
	if got := env.list(t, "?tag=zz-reading").Bookmarks; len(got) != 1 || got[0].URL != "https://example.com/c" {
		t.Fatalf("?tag=zz-reading = %+v", got)
	}

	// A deleted bookmark's tags stop counting.
	deleted := env.request(t, http.MethodDelete, "/api/bookmarks/"+a.ID, nil, true)
	deleted.Body.Close()
	after = env.tagCounts(t)
	if _, ok := after["zz-tools"]; ok {
		t.Fatalf("zz-tools still listed after its only bookmark was deleted")
	}
	if after["design"] != before["design"]+1 {
		t.Fatalf("design = %d after delete, want %d", after["design"], before["design"]+1)
	}

	// The /v1 alias serves it too.
	v1 := env.request(t, http.MethodGet, "/v1/tags", nil, false)
	if v1.StatusCode != http.StatusOK {
		t.Fatalf("/v1/tags = %d", v1.StatusCode)
	}
	v1.Body.Close()
}
