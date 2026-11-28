// Package transfer reads bookmark files exported by browsers and bookmark apps
// and writes AstralSync's own exports. It is pure: no HTTP, no SQL.
//
// Every importer turns its file into a Tree. Plan then cleans the tree (address
// rules, duplicates, limits) and is what the preview shows and Apply writes.
package transfer

import (
	"errors"
	"time"
)

// Tree is what a parser found, before any rule is applied.
type Tree struct {
	// Folders lists every folder path in file order, parents before children,
	// including folders that hold no bookmark.
	Folders [][]string
	Items   []Item
}

// Item is one bookmark as the source wrote it.
type Item struct {
	Path    []string // folder names from the top; empty means "no folder"
	URL     string
	Title   string
	Note    string
	Tags    []string
	AddedAt time.Time // zero when the source has no date
}

// Format is one importer.
type Format struct {
	ID     string
	Label  string
	Detect func(data []byte) bool
	Parse  func(data []byte) (*Tree, error)
}

// ErrUnknownFormat means no parser recognised the file.
var ErrUnknownFormat = errors.New("transfer: unknown format")

// addFolder records path and all of its ancestors once.
func (t *Tree) addFolder(seen map[string]bool, path []string) {
	for i := 1; i <= len(path); i++ {
		key := pathKey(path[:i])
		if seen[key] {
			continue
		}
		seen[key] = true
		t.Folders = append(t.Folders, append([]string(nil), path[:i]...))
	}
}

func pathKey(path []string) string {
	n := 0
	for _, p := range path {
		n += len(p) + 1
	}
	b := make([]byte, 0, n)
	for _, p := range path {
		b = append(b, p...)
		b = append(b, 0)
	}
	return string(b)
}

// unixTime reads a Unix timestamp in seconds, milliseconds or microseconds, as
// different exporters write them. Zero means "unknown".
func unixTime(v int64) time.Time {
	switch {
	case v <= 0:
		return time.Time{}
	case v >= 1e14: // microseconds
		return time.UnixMicro(v).UTC()
	case v >= 1e11: // milliseconds
		return time.UnixMilli(v).UTC()
	default:
		return time.Unix(v, 0).UTC()
	}
}
