package transfer

import (
	"bytes"
	"reflect"
	"strings"
	"testing"
	"time"
)

var exportNow = time.Date(2026, 11, 28, 12, 0, 0, 0, time.UTC)

func exportFixture() ExportSet {
	t1 := time.Date(2021, 3, 4, 5, 6, 7, 0, time.UTC)
	return ExportSet{
		Folders: []ExportFolder{
			{ID: "f1", Name: "Stash", Position: 0},
			{ID: "f2", Name: "Work", Position: 1},
			{ID: "f3", ParentID: "f2", Name: "Docs", Position: 0},
			{ID: "f4", Name: "A/B", Position: 2},
			{ID: "f5", Name: "Empty", Position: 3},
		},
		Bookmarks: []ExportBookmark{
			{FolderID: "f1", URL: "https://one.example/?a=1&b=2", Title: `<b>"Bold" & more</b>`, Note: "line one\nline two", Tags: []string{"x", "y, z"}, Position: 0, Created: t1},
			{FolderID: "f1", URL: "https://two.example/", Title: "=SUM(1+1)", Position: 1, Created: t1},
			{FolderID: "f3", URL: "https://three.example/doc", Title: "Doc", Tags: []string{"doc"}, Position: 0, Created: t1},
			{FolderID: "f4", URL: "https://four.example/", Title: "Slash", Position: 0, Created: t1},
			{FolderID: "f2", URL: "javascript:alert(1)", Title: "Never exported", Created: t1},
		},
	}
}

// roundTrip writes set, detects and parses the result and applies the import
// rules, as importing the file into an empty vault would.
func roundTrip(t *testing.T, format, wantDetect string) *Plan {
	t.Helper()
	var buf bytes.Buffer
	if err := Write(&buf, format, exportFixture(), exportNow); err != nil {
		t.Fatal(err)
	}
	f := Detect(buf.Bytes())
	if f == nil || f.ID != wantDetect {
		t.Fatalf("%s detected as %v, want %s\n%s", format, f, wantDetect, buf.String())
	}
	tree, err := f.Parse(buf.Bytes())
	if err != nil {
		t.Fatal(err)
	}
	return tree.Plan(f.ID, Options{Now: exportNow})
}

func TestRoundTripJSON(t *testing.T) {
	plan := roundTrip(t, ExportJSON, "astralsync-json")
	if plan.Counts.New != 4 || plan.Counts.Skipped[SkipBadScheme] != 0 {
		t.Fatalf("counts = %+v (the javascript: link must never be written)", plan.Counts)
	}
	wantFolders := [][]string{{"Stash"}, {"Work"}, {"Work", "Docs"}, {"A/B"}, {"Empty"}}
	if !reflect.DeepEqual(plan.Folders, wantFolders) {
		t.Fatalf("folders = %q", plan.Folders)
	}
	first := plan.Items[0]
	if first.Title != `<b>"Bold" & more</b>` || first.URL != "https://one.example/?a=1&b=2" ||
		!reflect.DeepEqual(first.Tags, []string{"x", "y, z"}) || !strings.Contains(first.Note, "line one\nline two") ||
		!first.AddedAt.Equal(time.Date(2021, 3, 4, 5, 6, 7, 0, time.UTC)) {
		t.Errorf("first = %+v", first)
	}
	// JSON is exact: the formula-looking title is not altered either.
	if plan.Items[1].Title != "=SUM(1+1)" {
		t.Errorf("title = %q", plan.Items[1].Title)
	}
}

func TestRoundTripNetscape(t *testing.T) {
	plan := roundTrip(t, ExportNetscape, "netscape-html")
	if plan.Counts.New != 4 {
		t.Fatalf("counts = %+v", plan.Counts)
	}
	wantFolders := [][]string{{"Stash"}, {"Work"}, {"Work", "Docs"}, {"A/B"}, {"Empty"}}
	if !reflect.DeepEqual(plan.Folders, wantFolders) {
		t.Fatalf("folders = %q", plan.Folders)
	}
	first := plan.Items[0]
	if first.Title != `<b>"Bold" & more</b>` || first.URL != "https://one.example/?a=1&b=2" ||
		!reflect.DeepEqual(first.Tags, []string{"x", "y z"}) || first.Note != "line one line two" ||
		!first.AddedAt.Equal(time.Date(2021, 3, 4, 5, 6, 7, 0, time.UTC)) {
		t.Errorf("first = %+v", first)
	}
}

func TestRoundTripCSV(t *testing.T) {
	plan := roundTrip(t, ExportCSV, "raindrop-csv")
	if plan.Counts.New != 4 {
		t.Fatalf("counts = %+v", plan.Counts)
	}
	// An empty folder has no row; "/" in a name cannot be told from nesting, so it is replaced.
	wantFolders := [][]string{{"Stash"}, {"Work"}, {"Work", "Docs"}, {"A\u2215B"}}
	if !reflect.DeepEqual(plan.Folders, wantFolders) {
		t.Fatalf("folders = %q", plan.Folders)
	}
	first := plan.Items[0]
	if first.Title != `<b>"Bold" & more</b>` || !reflect.DeepEqual(first.Tags, []string{"x", "y z"}) ||
		first.Note != "line one\nline two" || !first.AddedAt.Equal(time.Date(2021, 3, 4, 5, 6, 7, 0, time.UTC)) {
		t.Errorf("first = %+v", first)
	}
	if plan.Items[1].Title != "=SUM(1+1)" {
		t.Errorf("formula guard not undone on import: %q", plan.Items[1].Title)
	}
}

func TestCSVExportGuardsFormulas(t *testing.T) {
	var buf bytes.Buffer
	set := ExportSet{
		Folders:   []ExportFolder{{ID: "f", Name: "@evil"}},
		Bookmarks: []ExportBookmark{{FolderID: "f", URL: "https://a.example/", Title: "=cmd|' /C calc'!A0", Note: "+1", Tags: []string{"-2"}}},
	}
	if err := Write(&buf, ExportCSV, set, exportNow); err != nil {
		t.Fatal(err)
	}
	for _, cell := range []string{"'@evil", "'=cmd", "'+1", "'-2"} {
		if !strings.Contains(buf.String(), cell) {
			t.Errorf("export lacks guarded cell %q:\n%s", cell, buf.String())
		}
	}
}

func TestNetscapeExportEscapes(t *testing.T) {
	var buf bytes.Buffer
	set := ExportSet{
		Folders: []ExportFolder{{ID: "f", Name: `"><script>alert(1)</script>`}},
		Bookmarks: []ExportBookmark{{FolderID: "f", URL: `https://a.example/"onmouseover="x`,
			Title: "<img src=x onerror=alert(1)>", Note: "<script>", Tags: []string{`"><svg>`}}},
	}
	if err := Write(&buf, ExportNetscape, set, exportNow); err != nil {
		t.Fatal(err)
	}
	out := buf.String()
	for _, raw := range []string{"<script>", "<img", "<svg>", `"onmouseover="`} {
		if strings.Contains(out, raw) {
			t.Errorf("export contains unescaped %q:\n%s", raw, out)
		}
	}
}

func TestEmptyExportsStillParse(t *testing.T) {
	for _, format := range ExportFormats {
		var buf bytes.Buffer
		if err := Write(&buf, format, ExportSet{}, exportNow); err != nil {
			t.Fatal(err)
		}
		if format == ExportCSV {
			// A header only: no importer claims it as data, but Detect names it.
			if f := Detect(buf.Bytes()); f == nil || f.ID != "raindrop-csv" {
				t.Errorf("empty csv detected as %v", f)
			}
			continue
		}
		f := Detect(buf.Bytes())
		if f == nil {
			t.Errorf("%s: empty export not recognised:\n%s", format, buf.String())
			continue
		}
		if _, err := f.Parse(buf.Bytes()); err != nil {
			t.Errorf("%s: %v", format, err)
		}
	}
}

func TestUnknownExportFormat(t *testing.T) {
	if err := Write(&bytes.Buffer{}, "nope", ExportSet{}, exportNow); err == nil {
		t.Fatal("unknown export format accepted")
	}
	if _, _, ok := Meta("nope"); ok {
		t.Fatal("Meta accepted an unknown format")
	}
}

func TestAstralSyncJSONRejectsOtherVersions(t *testing.T) {
	src := `{"format":"astralsync","version":2,"folders":[],"bookmarks":[]}`
	if _, err := ByID("astralsync-json").Parse([]byte(src)); err == nil {
		t.Fatal("a newer export version must be refused, not guessed at")
	}
}

// Our own exports are claimed by exactly one importer, like every other file.
func TestExportsAreDetectedExactlyOnce(t *testing.T) {
	want := map[string]string{ExportNetscape: "netscape-html", ExportCSV: "raindrop-csv", ExportJSON: "astralsync-json"}
	for format, id := range want {
		var buf bytes.Buffer
		if err := Write(&buf, format, exportFixture(), exportNow); err != nil {
			t.Fatal(err)
		}
		var got []string
		for _, f := range Formats() {
			if f.Detect(buf.Bytes()) {
				got = append(got, f.ID)
			}
		}
		if !reflect.DeepEqual(got, []string{id}) {
			t.Errorf("%s matched %v, want only %s", format, got, id)
		}
	}
}
