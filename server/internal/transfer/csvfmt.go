package transfer

import (
	"bytes"
	"encoding/csv"
	"errors"
	"io"
	"strconv"
	"strings"
	"time"
)

func init() {
	register(&Format{
		ID:     "pocket-csv",
		Label:  "Pocket export (CSV)",
		Detect: func(d []byte) bool { return csvHeaderHas(d, "title", "url", "time_added") },
		Parse:  parsePocketCSV,
	})
	register(&Format{
		ID:     "raindrop-csv",
		Label:  "Raindrop export or import template (CSV)",
		Detect: isRaindropCSV,
		Parse:  func(d []byte) (*Tree, error) { return parseTableCSV(d, ",") },
	})
	register(&Format{
		ID:    "generic-csv",
		Label: "Spreadsheet (CSV with a url column)",
		Detect: func(d []byte) bool {
			return csvHeaderHas(d, "url") && !isRaindropCSV(d) && !csvHeaderHas(d, "time_added")
		},
		Parse: func(d []byte) (*Tree, error) { return parseTableCSV(d, ",;|") },
	})
	register(&Format{
		ID:     "url-list",
		Label:  "List of addresses (text)",
		Detect: isURLList,
		Parse:  parseURLList,
	})
}

func csvHeader(data []byte) []string {
	data = trimBOM(data)
	if i := bytes.IndexByte(data, '\n'); i >= 0 {
		data = data[:i]
	}
	r := csv.NewReader(bytes.NewReader(data))
	r.LazyQuotes = true
	r.FieldsPerRecord = -1
	rec, err := r.Read()
	if err != nil {
		return nil
	}
	for i := range rec {
		rec[i] = strings.ToLower(strings.TrimSpace(rec[i]))
	}
	return rec
}

func csvHeaderHas(data []byte, names ...string) bool {
	header := csvHeader(data)
	for _, n := range names {
		if indexOf(header, n) < 0 {
			return false
		}
	}
	return len(header) > 0
}

func isRaindropCSV(data []byte) bool {
	return csvHeaderHas(data, "url", "folder", "note", "created")
}

func indexOf(list []string, name string) int {
	for i, v := range list {
		if v == name {
			return i
		}
	}
	return -1
}

// column returns the index of the first header that matches one of names.
func column(header []string, names ...string) int {
	for _, n := range names {
		if i := indexOf(header, n); i >= 0 {
			return i
		}
	}
	return -1
}

func readCSV(data []byte) ([][]string, error) {
	r := csv.NewReader(bytes.NewReader(trimBOM(data)))
	r.LazyQuotes = true
	r.FieldsPerRecord = -1
	r.TrimLeadingSpace = true
	var rows [][]string
	for {
		rec, err := r.Read()
		if errors.Is(err, io.EOF) {
			return rows, nil
		}
		if err != nil {
			return nil, err
		}
		rows = append(rows, rec)
	}
}

func cell(rec []string, i int) string {
	if i < 0 || i >= len(rec) {
		return ""
	}
	return unquoteFormula(strings.TrimSpace(rec[i]))
}

// unquoteFormula undoes the leading ' our own CSV export adds before = + - @.
func unquoteFormula(s string) string {
	if len(s) >= 2 && s[0] == '\'' && strings.ContainsRune("=+-@\t\r", rune(s[1])) {
		return s[1:]
	}
	return s
}

func parsePocketCSV(data []byte) (*Tree, error) {
	rows, err := readCSV(data)
	if err != nil {
		return nil, err
	}
	tree := &Tree{}
	if len(rows) == 0 {
		return tree, nil
	}
	header := lowerAll(rows[0])
	ti, ui := column(header, "title"), column(header, "url")
	ai, gi := column(header, "time_added"), column(header, "tags")
	for _, rec := range rows[1:] {
		item := Item{URL: cell(rec, ui), Title: cell(rec, ti), Tags: splitList(cell(rec, gi), "|")}
		if n, err := strconv.ParseInt(cell(rec, ai), 10, 64); err == nil {
			item.AddedAt = unixTime(n)
		}
		tree.Items = append(tree.Items, item)
	}
	return tree, nil
}

func lowerAll(rec []string) []string {
	out := make([]string, len(rec))
	for i, v := range rec {
		out[i] = strings.ToLower(strings.TrimSpace(v))
	}
	return out
}

// parseTableCSV reads the Raindrop layout and spreadsheet variants of it:
// folder (nested with /), url, title, note, tags, created.
func parseTableCSV(data []byte, tagSeps string) (*Tree, error) {
	rows, err := readCSV(data)
	if err != nil {
		return nil, err
	}
	tree := &Tree{}
	if len(rows) == 0 {
		return tree, nil
	}
	header := lowerAll(rows[0])
	ui := column(header, "url")
	ti := column(header, "title", "name")
	ni := column(header, "note", "notes", "description")
	gi := column(header, "tags")
	fi := column(header, "folder", "collection", "path")
	ci := column(header, "created", "date", "added")
	seen := map[string]bool{}
	for _, rec := range rows[1:] {
		item := Item{URL: cell(rec, ui), Title: cell(rec, ti), Note: cell(rec, ni), AddedAt: parseFlexibleDate(cell(rec, ci))}
		item.Tags = splitAny(cell(rec, gi), tagSeps)
		if f := cell(rec, fi); f != "" {
			item.Path = splitList(f, "/")
			tree.addFolder(seen, item.Path)
		}
		tree.Items = append(tree.Items, item)
	}
	return tree, nil
}

func splitAny(s, seps string) []string {
	var out []string
	for _, part := range strings.FieldsFunc(s, func(r rune) bool { return strings.ContainsRune(seps, r) }) {
		if part = strings.TrimSpace(part); part != "" {
			out = append(out, part)
		}
	}
	return out
}

// parseFlexibleDate reads a Unix timestamp or an ISO 8601 date.
func parseFlexibleDate(s string) time.Time {
	if s == "" {
		return time.Time{}
	}
	if n, err := strconv.ParseInt(s, 10, 64); err == nil {
		return unixTime(n)
	}
	return isoTime(s)
}

func isURLList(data []byte) bool {
	n := 0
	for _, line := range strings.Split(string(trimBOM(data)), "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		l := strings.ToLower(line)
		if !(strings.HasPrefix(l, "http://") || strings.HasPrefix(l, "https://")) || strings.ContainsAny(line, " \t") {
			return false
		}
		n++
	}
	return n > 0
}

func parseURLList(data []byte) (*Tree, error) {
	tree := &Tree{}
	for _, line := range strings.Split(string(trimBOM(data)), "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		tree.Items = append(tree.Items, Item{URL: line})
	}
	return tree, nil
}
