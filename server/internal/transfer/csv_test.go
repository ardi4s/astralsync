package transfer

import (
	"reflect"
	"testing"
	"time"
)

func TestPocketCSV(t *testing.T) {
	tree := parse(t, "pocket-csv", "pocket.csv")
	if len(tree.Items) != 2 {
		t.Fatalf("items = %+v", tree.Items)
	}
	a := tree.Items[0]
	if a.Title != "Pocket post" || !reflect.DeepEqual(a.Tags, []string{"one", "two words"}) || !a.AddedAt.Equal(time.Unix(1600000000, 0)) {
		t.Errorf("a = %+v", a)
	}
	if tree.Items[1].Title != "" || len(tree.Items[1].Tags) != 0 {
		t.Errorf("b = %+v", tree.Items[1])
	}
}

func TestRaindropCSV(t *testing.T) {
	tree := parse(t, "raindrop-csv", "raindrop.csv")
	if !reflect.DeepEqual(tree.Folders, [][]string{{"Folder"}, {"Folder", "Nested folder"}}) {
		t.Fatalf("folders = %q", tree.Folders)
	}
	a, b, c := tree.Items[0], tree.Items[1], tree.Items[2]
	if a.Note != "A note" || !reflect.DeepEqual(a.Tags, []string{"search", "app"}) || !a.AddedAt.Equal(time.Unix(1629980125, 0)) {
		t.Errorf("a = %+v", a)
	}
	if b.Title != "Two, with comma" || !reflect.DeepEqual(b.Path, []string{"Folder", "Nested folder"}) ||
		!b.AddedAt.Equal(time.Date(2021, 8, 26, 12, 55, 25, 0, time.UTC)) {
		t.Errorf("b = %+v", b)
	}
	if len(c.Path) != 0 || !c.AddedAt.IsZero() {
		t.Errorf("c = %+v", c)
	}
}

func TestRaindropExportColumns(t *testing.T) {
	src := "id,title,note,excerpt,url,folder,tags,created,cover,highlights,favorite\n" +
		"1,T,N,E,https://example.com/x,F,\"a, b\",2021-08-26T12:55:25.000Z,,,false\n"
	f := Detect([]byte(src))
	if f == nil || f.ID != "raindrop-csv" {
		t.Fatalf("detected %v", f)
	}
	tree, err := f.Parse([]byte(src))
	if err != nil || len(tree.Items) != 1 || tree.Items[0].Note != "N" || !reflect.DeepEqual(tree.Items[0].Tags, []string{"a", "b"}) {
		t.Fatalf("tree = %+v err = %v", tree, err)
	}
}

func TestGenericCSV(t *testing.T) {
	tree := parse(t, "generic-csv", "sheet.csv")
	a := tree.Items[0]
	if a.Title != "Sheet one" || !reflect.DeepEqual(a.Path, []string{"Work"}) ||
		!reflect.DeepEqual(a.Tags, []string{"a", "b", "c"}) || !a.AddedAt.Equal(time.Date(2020, 1, 2, 0, 0, 0, 0, time.UTC)) {
		t.Errorf("a = %+v", a)
	}
	if got := tree.Items[1].Title; got != `=HYPERLINK("x")` {
		t.Errorf("formula guard not removed: %q", got)
	}
}

func TestURLList(t *testing.T) {
	tree := parse(t, "url-list", "urls.txt")
	if len(tree.Items) != 2 || tree.Items[1].URL != "http://example.org/u2" {
		t.Fatalf("items = %+v", tree.Items)
	}
	for _, no := range []string{"", "\n\n", "hello", "https://a.example/ and more", "# only a comment"} {
		if isURLList([]byte(no)) {
			t.Errorf("%q detected as a URL list", no)
		}
	}
}

func TestCSVDetectIsExclusive(t *testing.T) {
	want := map[string]string{
		"pocket.csv": "pocket-csv", "raindrop.csv": "raindrop-csv", "sheet.csv": "generic-csv", "urls.txt": "url-list",
	}
	for file, id := range want {
		var got []string
		for _, f := range Formats() {
			if f.Detect(trimBOM(fixture(t, file))) {
				got = append(got, f.ID)
			}
		}
		if !reflect.DeepEqual(got, []string{id}) {
			t.Errorf("%s matched %v, want only %s", file, got, id)
		}
	}
}

func TestCSVOddInput(t *testing.T) {
	// BOM, CRLF, ragged rows and a stray quote must not fail the whole file.
	src := "\xef\xbb\xbfurl,title\r\nhttps://a.example/,He said \"hi\"\r\nhttps://b.example/\r\n"
	f := Detect([]byte(src))
	if f == nil || f.ID != "generic-csv" {
		t.Fatalf("detected %v", f)
	}
	tree, err := f.Parse([]byte(src))
	if err != nil || len(tree.Items) != 2 {
		t.Fatalf("tree = %+v err = %v", tree, err)
	}
}
