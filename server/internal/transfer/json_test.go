package transfer

import (
	"reflect"
	"testing"
	"time"
)

func parse(t *testing.T, id, file string) *Tree {
	t.Helper()
	tree, err := ByID(id).Parse(fixture(t, file))
	if err != nil {
		t.Fatalf("%s: %v", id, err)
	}
	return tree
}

// Every fixture must be claimed by exactly one importer, so the order in which
// importers register can never change the result.
func TestDetectIsExclusive(t *testing.T) {
	want := map[string]string{
		"browser.html":    "netscape-html",
		"floccus.xbel":    "xbel",
		"firefox.json":    "firefox-json",
		"chrome.json":     "chrome-json",
		"linkwarden.json": "linkwarden-json",
		"karakeep.json":   "karakeep-json",
		"pinboard.json":   "pinboard-json",
		"omnivore.json":   "omnivore-json",
	}
	for file, id := range want {
		data := trimBOM(fixture(t, file))
		var got []string
		for _, f := range Formats() {
			if f.Detect(data) {
				got = append(got, f.ID)
			}
		}
		if !reflect.DeepEqual(got, []string{id}) {
			t.Errorf("%s matched %v, want only %s", file, got, id)
		}
	}
}

func TestFirefoxJSON(t *testing.T) {
	tree := parse(t, "firefox-json", "firefox.json")
	wantFolders := [][]string{{"Bookmarks Menu"}, {"Bookmarks Toolbar"}, {"Bookmarks Toolbar", "Sub"}}
	if !reflect.DeepEqual(tree.Folders, wantFolders) {
		t.Fatalf("folders = %q", tree.Folders)
	}
	m := tree.Items[0]
	if m.URL != "https://www.mozilla.org/" || m.Note != "The makers" ||
		!reflect.DeepEqual(m.Tags, []string{"browser", "open web"}) ||
		!m.AddedAt.Equal(time.Unix(1600000100, 0)) || !reflect.DeepEqual(m.Path, []string{"Bookmarks Menu"}) {
		t.Errorf("mozilla = %+v", m)
	}
	// The place: query is parsed, then dropped by Plan.
	plan := tree.Plan("firefox-json", Options{})
	if plan.Counts.New != 1 || plan.Counts.Skipped[SkipBadScheme] != 1 {
		t.Errorf("counts = %+v", plan.Counts)
	}
}

func TestChromeJSON(t *testing.T) {
	tree := parse(t, "chrome-json", "chrome.json")
	wantFolders := [][]string{{"Bookmarks bar"}, {"Bookmarks bar", "Work"}, {"Other bookmarks"}, {"Mobile bookmarks"}}
	if !reflect.DeepEqual(tree.Folders, wantFolders) {
		t.Fatalf("folders = %q", tree.Folders)
	}
	if len(tree.Items) != 3 {
		t.Fatalf("items = %+v", tree.Items)
	}
	// 13245000000000000 µs since 1601 is 2020-09-14 in Unix time.
	if got := tree.Items[0].AddedAt; got.Year() != 2020 {
		t.Errorf("go.dev added = %v", got)
	}
	if !tree.Items[1].AddedAt.IsZero() || !tree.Items[2].AddedAt.IsZero() {
		t.Errorf("missing or zero dates must stay unknown: %v %v", tree.Items[1].AddedAt, tree.Items[2].AddedAt)
	}
	if !reflect.DeepEqual(tree.Items[2].Path, []string{"Mobile bookmarks"}) {
		t.Errorf("mobile path = %q", tree.Items[2].Path)
	}
}

func TestLinkwardenJSON(t *testing.T) {
	tree := parse(t, "linkwarden-json", "linkwarden.json")
	if !reflect.DeepEqual(tree.Folders, [][]string{{"Reading"}, {"Reading", "Deep"}}) {
		t.Fatalf("folders = %q", tree.Folders)
	}
	p := tree.Items[0]
	if p.Title != "Post" || p.Note != "nice" || !reflect.DeepEqual(p.Tags, []string{"blog", "go"}) ||
		!p.AddedAt.Equal(time.Date(2024, 5, 6, 7, 8, 9, 0, time.UTC)) {
		t.Errorf("post = %+v", p)
	}
	if !reflect.DeepEqual(tree.Items[1].Path, []string{"Reading", "Deep"}) {
		t.Errorf("nested path = %q", tree.Items[1].Path)
	}
}

func TestKarakeepJSON(t *testing.T) {
	tree := parse(t, "karakeep-json", "karakeep.json")
	if !reflect.DeepEqual(tree.Folders, [][]string{{"Top"}, {"Top", "Child"}}) {
		t.Fatalf("folders = %q (smart lists are not folders)", tree.Folders)
	}
	a := tree.Items[0]
	if a.URL != "https://example.com/k" || a.Note != "remember" || !reflect.DeepEqual(a.Path, []string{"Top", "Child"}) ||
		!reflect.DeepEqual(a.Tags, []string{"x", "y"}) || !a.AddedAt.Equal(time.Unix(1700000000, 0)) {
		t.Errorf("a = %+v", a)
	}
	plan := tree.Plan("karakeep-json", Options{})
	if plan.Counts.New != 2 || plan.Counts.Skipped[SkipEmptyURL] != 1 {
		t.Errorf("counts = %+v (the text note has no address)", plan.Counts)
	}
}

func TestPinboardJSON(t *testing.T) {
	tree := parse(t, "pinboard-json", "pinboard.json")
	p := tree.Items[0]
	if p.Title != "Pin title" || p.Note != "pin note" || !reflect.DeepEqual(p.Tags, []string{"alpha", "beta"}) ||
		!p.AddedAt.Equal(time.Date(2013, 4, 5, 6, 7, 8, 0, time.UTC)) {
		t.Errorf("pin = %+v", p)
	}
}

func TestOmnivoreJSON(t *testing.T) {
	tree := parse(t, "omnivore-json", "omnivore.json")
	o := tree.Items[0]
	if o.Title != "Read later" || !reflect.DeepEqual(o.Tags, []string{"news", "tech"}) ||
		!o.AddedAt.Equal(time.Date(2023, 1, 2, 3, 4, 5, 0, time.UTC)) {
		t.Errorf("omnivore = %+v", o)
	}
}

func TestJSONParsersRejectBrokenInput(t *testing.T) {
	for _, id := range []string{"firefox-json", "chrome-json", "linkwarden-json", "karakeep-json", "pinboard-json", "omnivore-json"} {
		if _, err := ByID(id).Parse([]byte(`{"broken":`)); err == nil {
			t.Errorf("%s accepted broken JSON", id)
		}
	}
}

func TestLinkwardenParentLoop(t *testing.T) {
	src := `{"collections":[{"id":1,"name":"A","parentId":2,"links":[]},{"id":2,"name":"B","parentId":1,"links":[{"name":"x","url":"https://e.example/"}]}]}`
	tree, err := ByID("linkwarden-json").Parse([]byte(src))
	if err != nil {
		t.Fatal(err)
	}
	plan := tree.Plan("linkwarden-json", Options{})
	if plan.Counts.New != 1 {
		t.Fatalf("a parent loop must not hang or lose the bookmark: %+v", plan.Counts)
	}
}
