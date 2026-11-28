package transfer

import (
	"encoding/csv"
	"encoding/json"
	"fmt"
	"html"
	"io"
	"strings"
	"time"
)

// ExportFolder is one folder of the vault, in sibling order.
type ExportFolder struct {
	ID       string
	ParentID string // "" for a top-level folder (or the root of a partial export)
	Name     string
	Position int
	Created  time.Time
}

// ExportBookmark is one live bookmark.
type ExportBookmark struct {
	FolderID string
	URL      string
	Title    string
	Note     string
	Tags     []string
	Position int
	Created  time.Time
}

// ExportSet is what the writers share. Folders are listed parents first and in
// sibling order; bookmarks are in folder order, then position.
type ExportSet struct {
	Folders   []ExportFolder
	Bookmarks []ExportBookmark
}

// Export format IDs for GET /api/export.
const (
	ExportNetscape = "netscape-html"
	ExportCSV      = "csv"
	ExportJSON     = "astralsync-json"
)

// ExportFormats lists what Write accepts.
var ExportFormats = []string{ExportNetscape, ExportCSV, ExportJSON}

// Meta returns the content type and file extension of an export format.
func Meta(format string) (contentType, ext string, ok bool) {
	switch format {
	case ExportNetscape:
		return "text/html; charset=utf-8", "html", true
	case ExportCSV:
		return "text/csv; charset=utf-8", "csv", true
	case ExportJSON:
		return "application/json; charset=utf-8", "json", true
	}
	return "", "", false
}

// Write renders set in the given export format.
func Write(w io.Writer, format string, set ExportSet, now time.Time) error {
	switch format {
	case ExportNetscape:
		return writeNetscape(w, set)
	case ExportCSV:
		return writeCSV(w, set)
	case ExportJSON:
		return writeJSON(w, set, now)
	}
	return fmt.Errorf("transfer: unknown export format %q", format)
}

// exportable keeps only http(s) addresses, so a stray scheme in old data can
// never execute when an export is opened.
func exportable(raw string) bool {
	l := strings.ToLower(strings.TrimSpace(raw))
	return strings.HasPrefix(l, "http://") || strings.HasPrefix(l, "https://")
}

type exportIndex struct {
	children  map[string][]ExportFolder
	bookmarks map[string][]ExportBookmark
	names     map[string]ExportFolder
}

func indexSet(set ExportSet) exportIndex {
	idx := exportIndex{
		children:  map[string][]ExportFolder{},
		bookmarks: map[string][]ExportBookmark{},
		names:     map[string]ExportFolder{},
	}
	for _, f := range set.Folders {
		idx.children[f.ParentID] = append(idx.children[f.ParentID], f)
		idx.names[f.ID] = f
	}
	for _, b := range set.Bookmarks {
		if exportable(b.URL) {
			idx.bookmarks[b.FolderID] = append(idx.bookmarks[b.FolderID], b)
		}
	}
	return idx
}

// ---- Netscape HTML -------------------------------------------------------

func writeNetscape(w io.Writer, set ExportSet) error {
	idx := indexSet(set)
	var b strings.Builder
	b.WriteString("<!DOCTYPE NETSCAPE-Bookmark-file-1>\n")
	b.WriteString("<!-- This is an automatically generated file. -->\n")
	b.WriteString("<META HTTP-EQUIV=\"Content-Type\" CONTENT=\"text/html; charset=UTF-8\">\n")
	b.WriteString("<TITLE>Bookmarks</TITLE>\n<H1>Bookmarks</H1>\n<DL><p>\n")
	var walk func(parent string, depth int)
	walk = func(parent string, depth int) {
		pad := strings.Repeat("    ", depth)
		for _, f := range idx.children[parent] {
			fmt.Fprintf(&b, "%s<DT><H3%s>%s</H3>\n%s<DL><p>\n", pad, addDate(f.Created), html.EscapeString(f.Name), pad)
			walk(f.ID, depth+1)
			fmt.Fprintf(&b, "%s</DL><p>\n", pad)
		}
		for _, bm := range idx.bookmarks[parent] {
			fmt.Fprintf(&b, "%s<DT><A HREF=\"%s\"%s%s>%s</A>\n", pad,
				html.EscapeString(bm.URL), addDate(bm.Created), tagsAttr(bm.Tags), html.EscapeString(bm.Title))
			if note := strings.TrimSpace(bm.Note); note != "" {
				fmt.Fprintf(&b, "%s<DD>%s\n", pad, html.EscapeString(note))
			}
		}
	}
	// Bookmarks that sit in no listed folder (a partial export of a folder) are
	// written under their folder; the walk starts at the top of the set.
	walk("", 1)
	b.WriteString("</DL><p>\n")
	_, err := io.WriteString(w, b.String())
	return err
}

func addDate(t time.Time) string {
	if t.IsZero() {
		return ""
	}
	return fmt.Sprintf(" ADD_DATE=\"%d\"", t.Unix())
}

func tagsAttr(tags []string) string {
	clean := make([]string, 0, len(tags))
	for _, t := range tags {
		// A comma separates tags in this format.
		if t = strings.TrimSpace(strings.ReplaceAll(t, ",", " ")); t != "" {
			clean = append(clean, t)
		}
	}
	if len(clean) == 0 {
		return ""
	}
	return fmt.Sprintf(" TAGS=\"%s\"", html.EscapeString(strings.Join(clean, ",")))
}

// ---- CSV (Raindrop columns) ----------------------------------------------

var csvHeaderRow = []string{"folder", "url", "title", "note", "tags", "created"}

func writeCSV(w io.Writer, set ExportSet) error {
	idx := indexSet(set)
	out := csv.NewWriter(w)
	if err := out.Write(csvHeaderRow); err != nil {
		return err
	}
	var walk func(parent string, path []string) error
	walk = func(parent string, path []string) error {
		for _, bm := range idx.bookmarks[parent] {
			created := ""
			if !bm.Created.IsZero() {
				created = bm.Created.UTC().Format(time.RFC3339)
			}
			tags := make([]string, 0, len(bm.Tags))
			for _, t := range bm.Tags {
				if t = strings.TrimSpace(strings.ReplaceAll(t, ",", " ")); t != "" {
					tags = append(tags, t)
				}
			}
			if err := out.Write([]string{
				guardCell(strings.Join(path, "/")), bm.URL, guardCell(bm.Title), guardCell(bm.Note),
				guardCell(strings.Join(tags, ", ")), created,
			}); err != nil {
				return err
			}
		}
		for _, f := range idx.children[parent] {
			// "/" separates levels in this format.
			name := strings.ReplaceAll(f.Name, "/", "\u2215")
			if err := walk(f.ID, append(append([]string(nil), path...), name)); err != nil {
				return err
			}
		}
		return nil
	}
	if err := walk("", nil); err != nil {
		return err
	}
	out.Flush()
	return out.Error()
}

// guardCell stops a spreadsheet from running a cell as a formula.
func guardCell(s string) string {
	if s != "" && strings.ContainsRune("=+-@\t\r", rune(s[0])) {
		return "'" + s
	}
	return s
}

// ---- AstralSync JSON -----------------------------------------------------

type jsonFolder struct {
	ID       string `json:"id"`
	ParentID string `json:"parentId,omitempty"`
	Name     string `json:"name"`
	Position int    `json:"position"`
	Created  string `json:"createdAt,omitempty"`
}

type jsonBookmark struct {
	FolderID string   `json:"folderId"`
	URL      string   `json:"url"`
	Title    string   `json:"title"`
	Note     string   `json:"note,omitempty"`
	Tags     []string `json:"tags"`
	Position int      `json:"position"`
	Created  string   `json:"createdAt,omitempty"`
}

type jsonFile struct {
	Format     string         `json:"format"`
	Version    int            `json:"version"`
	ExportedAt string         `json:"exportedAt"`
	Folders    []jsonFolder   `json:"folders"`
	Bookmarks  []jsonBookmark `json:"bookmarks"`
}

func writeJSON(w io.Writer, set ExportSet, now time.Time) error {
	file := jsonFile{Format: "astralsync", Version: 1, ExportedAt: now.UTC().Format(time.RFC3339),
		Folders: []jsonFolder{}, Bookmarks: []jsonBookmark{}}
	for _, f := range set.Folders {
		file.Folders = append(file.Folders, jsonFolder{ID: f.ID, ParentID: f.ParentID, Name: f.Name,
			Position: f.Position, Created: rfc(f.Created)})
	}
	for _, b := range set.Bookmarks {
		if !exportable(b.URL) {
			continue
		}
		tags := b.Tags
		if tags == nil {
			tags = []string{}
		}
		file.Bookmarks = append(file.Bookmarks, jsonBookmark{FolderID: b.FolderID, URL: b.URL, Title: b.Title,
			Note: b.Note, Tags: tags, Position: b.Position, Created: rfc(b.Created)})
	}
	enc := json.NewEncoder(w)
	enc.SetIndent("", "  ")
	return enc.Encode(file)
}

func rfc(t time.Time) string {
	if t.IsZero() {
		return ""
	}
	return t.UTC().Format(time.RFC3339)
}

func init() {
	register(&Format{
		ID:    "astralsync-json",
		Label: "AstralSync export (JSON)",
		Detect: func(data []byte) bool {
			keys := jsonObjectKeys(data)
			if !hasKeys(keys, "format", "version", "bookmarks") {
				return false
			}
			var name string
			return json.Unmarshal(keys["format"], &name) == nil && name == "astralsync"
		},
		Parse: parseAstralSync,
	})
}

func parseAstralSync(data []byte) (*Tree, error) {
	var file jsonFile
	if err := json.Unmarshal(trimBOM(data), &file); err != nil {
		return nil, err
	}
	if file.Version != 1 {
		return nil, fmt.Errorf("transfer: unsupported AstralSync export version %d", file.Version)
	}
	names := map[string]string{}
	parents := map[string]string{}
	for _, f := range file.Folders {
		names[f.ID] = f.Name
		parents[f.ID] = f.ParentID
	}
	pathOf := func(id string) []string {
		var path []string
		for guard := 0; guard < 64 && id != ""; guard++ {
			name, ok := names[id]
			if !ok {
				break
			}
			path = append([]string{name}, path...)
			id = parents[id]
		}
		return path
	}
	tree := &Tree{}
	seen := map[string]bool{}
	for _, f := range file.Folders {
		tree.addFolder(seen, pathOf(f.ID))
	}
	for _, b := range file.Bookmarks {
		tree.Items = append(tree.Items, Item{
			Path: pathOf(b.FolderID), URL: b.URL, Title: b.Title, Note: b.Note,
			Tags: b.Tags, AddedAt: isoTime(b.Created),
		})
	}
	return tree, nil
}
