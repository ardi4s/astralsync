package transfer

import (
	"os"
	"reflect"
	"strings"
	"testing"
	"time"
)

func fixture(t *testing.T, name string) []byte {
	t.Helper()
	data, err := os.ReadFile("testdata/" + name)
	if err != nil {
		t.Fatal(err)
	}
	return data
}

func TestDetect(t *testing.T) {
	cases := map[string]string{
		"browser.html":       "netscape-html",
		"floccus.xbel":       "xbel",
		"billion-laughs.xml": "xbel",
	}
	for file, want := range cases {
		f := Detect(fixture(t, file))
		if f == nil || f.ID != want {
			t.Errorf("%s detected as %v, want %s", file, f, want)
		}
	}
	for _, junk := range []string{"", "hello", "{}", "\x00\x01\x02"} {
		if f := Detect([]byte(junk)); f != nil && f.ID != "url-list" {
			t.Errorf("%q detected as %s, want nothing", junk, f.ID)
		}
	}
}

func TestParseNetscape(t *testing.T) {
	tree, err := ByID("netscape-html").Parse(fixture(t, "browser.html"))
	if err != nil {
		t.Fatal(err)
	}
	wantFolders := [][]string{
		{"Bookmarks bar"},
		{"Bookmarks bar", "Dev & Tools"},
		{"Bookmarks bar", "Empty"},
	}
	if !reflect.DeepEqual(tree.Folders, wantFolders) {
		t.Fatalf("folders = %q, want %q", tree.Folders, wantFolders)
	}
	if len(tree.Items) != 5 {
		t.Fatalf("items = %d, want 5: %+v", len(tree.Items), tree.Items)
	}
	a := tree.Items[0]
	if a.URL != "https://example.com/a" || a.Title != "Example A" || a.Note != "A note about A" {
		t.Errorf("A = %+v", a)
	}
	if !reflect.DeepEqual(a.Path, []string{"Bookmarks bar"}) {
		t.Errorf("A path = %q", a.Path)
	}
	if !reflect.DeepEqual(a.Tags, []string{"one", "Two", "one"}) {
		t.Errorf("A tags = %q", a.Tags)
	}
	if !a.AddedAt.Equal(time.Unix(1600000100, 0)) {
		t.Errorf("A added = %v", a.AddedAt)
	}
	if got := tree.Items[1].Path; !reflect.DeepEqual(got, []string{"Bookmarks bar", "Dev & Tools"}) {
		t.Errorf("Go path = %q", got)
	}
	top := tree.Items[4]
	if len(top.Path) != 0 || top.Title != "Top level" {
		t.Errorf("top = %+v", top)
	}
}

func TestParseNetscapeDLAfterDT(t *testing.T) {
	// Some exporters close the <DT> before the folder's <DL>.
	src := `<DL><p><DT><H3>F</H3></DT><DL><p><DT><A HREF="https://a.example/">A</A></DL><p></DL>`
	tree, err := ByID("netscape-html").Parse([]byte(src))
	if err != nil {
		t.Fatal(err)
	}
	if len(tree.Items) != 1 || !reflect.DeepEqual(tree.Items[0].Path, []string{"F"}) {
		t.Fatalf("items = %+v", tree.Items)
	}
}

func TestParseXBEL(t *testing.T) {
	tree, err := ByID("xbel").Parse(fixture(t, "floccus.xbel"))
	if err != nil {
		t.Fatal(err)
	}
	wantFolders := [][]string{{"Reading"}, {"Reading", "Deep"}}
	if !reflect.DeepEqual(tree.Folders, wantFolders) {
		t.Fatalf("folders = %q", tree.Folders)
	}
	if len(tree.Items) != 3 {
		t.Fatalf("items = %+v", tree.Items)
	}
	post := tree.Items[0]
	if post.Title != "A & B post" || post.Note != "Worth re-reading" ||
		!reflect.DeepEqual(post.Path, []string{"Reading"}) ||
		!post.AddedAt.Equal(time.Date(2021, 3, 4, 5, 6, 7, 0, time.UTC)) {
		t.Errorf("post = %+v", post)
	}
	if got := tree.Items[1].Path; !reflect.DeepEqual(got, []string{"Reading", "Deep"}) {
		t.Errorf("deep path = %q", got)
	}
	if len(tree.Items[2].Path) != 0 {
		t.Errorf("loose path = %q", tree.Items[2].Path)
	}
}

func TestXBELRefusesEntityBomb(t *testing.T) {
	done := make(chan error, 1)
	go func() {
		_, err := ByID("xbel").Parse(fixture(t, "billion-laughs.xml"))
		done <- err
	}()
	select {
	case err := <-done:
		if err == nil {
			t.Fatal("entity definitions must be refused, got no error")
		}
	case <-time.After(2 * time.Second):
		t.Fatal("parser did not return")
	}
}

func TestPlanRules(t *testing.T) {
	tree, _ := ByID("netscape-html").Parse(fixture(t, "browser.html"))
	now := time.Date(2026, 11, 28, 0, 0, 0, 0, time.UTC)
	plan := tree.Plan("netscape-html", Options{Now: now})

	// 5 items: the bookmarklet is skipped and "Same as A" repeats A.
	if plan.Counts.Total != 5 || plan.Counts.New != 3 {
		t.Fatalf("counts = %+v", plan.Counts)
	}
	if plan.Counts.Skipped[SkipBadScheme] != 1 || plan.Counts.Skipped[SkipInFileCopy] != 1 {
		t.Errorf("skipped = %v", plan.Counts.Skipped)
	}
	if plan.Counts.Folders != 3 || plan.Counts.Tags != 2 {
		t.Errorf("folders/tags = %d/%d, want 3/2 (one and Two, repeats dropped)", plan.Counts.Folders, plan.Counts.Tags)
	}
	if got := plan.Items[0].Tags; !reflect.DeepEqual(got, []string{"one", "Two"}) {
		t.Errorf("tags = %q", got)
	}
	// No date in the file: the import time is used.
	if !plan.Items[2].AddedAt.Equal(now) {
		t.Errorf("undated = %v, want now", plan.Items[2].AddedAt)
	}
}

func TestPlanSkipsExisting(t *testing.T) {
	tree := &Tree{Items: []Item{{URL: "https://Example.com/x/"}, {URL: "https://new.example/"}}}
	plan := tree.Plan("x", Options{Existing: map[string]bool{"https://example.com/x": true}})
	if plan.Counts.New != 1 || plan.Counts.Skipped[SkipInVaultCopy] != 1 {
		t.Fatalf("counts = %+v", plan.Counts)
	}
}

func TestPlanLimits(t *testing.T) {
	long := strings.Repeat("é", 600)
	deep := []string{"1", "2", "3", "4", "5", "6", "7", "8", "9"}
	future := time.Now().AddDate(2, 0, 0)
	tree := &Tree{Items: []Item{
		{URL: "https://a.example/", Title: long, Note: strings.Repeat("n", 6000), Path: deep, AddedAt: future},
		{URL: "https://b.example/", AddedAt: time.Date(1980, 1, 1, 0, 0, 0, 0, time.UTC)},
		{URL: "https://c.example/", Title: "  bad\x00\ttitle\xff ", Tags: []string{strings.Repeat("t", 65), "ok"}},
		{URL: ""},
		{URL: "file:///etc/passwd"},
		{URL: "https://"},
	}}
	now := time.Date(2026, 11, 28, 0, 0, 0, 0, time.UTC)
	plan := tree.Plan("x", Options{Now: now})
	a := plan.Items[0]
	if n := len([]rune(a.Title)); n != MaxTitleRunes {
		t.Errorf("title runes = %d", n)
	}
	if n := len([]rune(a.Note)); n != MaxNoteRunes {
		t.Errorf("note runes = %d", n)
	}
	if len(a.Path) != DefaultMaxDepth {
		t.Errorf("path depth = %d, want %d", len(a.Path), DefaultMaxDepth)
	}
	if !a.AddedAt.Equal(now) || !plan.Items[1].AddedAt.Equal(now) {
		t.Errorf("implausible dates must become now: %v %v", a.AddedAt, plan.Items[1].AddedAt)
	}
	if plan.Items[1].Title != "b.example" {
		t.Errorf("missing title = %q", plan.Items[1].Title)
	}
	c := plan.Items[2]
	if c.Title != "badtitle" && c.Title != "bad title" {
		t.Errorf("control characters kept: %q", c.Title)
	}
	if !reflect.DeepEqual(c.Tags, []string{"ok"}) {
		t.Errorf("tags = %q", c.Tags)
	}
	if plan.Counts.Skipped[SkipEmptyURL] != 1 || plan.Counts.Skipped[SkipBadScheme] != 1 || plan.Counts.Skipped[SkipInvalidURL] != 1 {
		t.Errorf("skipped = %v", plan.Counts.Skipped)
	}
}
