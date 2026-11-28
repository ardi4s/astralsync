package transfer

import (
	"net/url"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/astralsync/astralsync/server/internal/model"
)

// Limits shared by every importer (R19.12).
const (
	MaxItems      = 100000
	MaxTitleRunes = 500
	MaxNoteRunes  = 5000
	MaxFolderName = 200
	MaxTags       = 50
	MaxTagBytes   = 64
	// DefaultMaxDepth is the folder depth available under the import folder:
	// the vault allows 8 levels and the import folder takes one.
	DefaultMaxDepth = 7
)

// Skip reasons reported in Counts.Skipped.
const (
	SkipEmptyURL    = "empty_url"
	SkipBadScheme   = "unsupported_scheme"
	SkipInvalidURL  = "invalid_url"
	SkipOverLimit   = "over_item_limit"
	SkipInFileCopy  = "repeated_in_file"
	SkipInVaultCopy = "already_in_vault"
)

// Options tune Plan.
type Options struct {
	// Existing holds the normalised addresses already in the vault.
	Existing map[string]bool
	// Now replaces a missing or implausible date.
	Now time.Time
	// MaxDepth is the deepest folder level kept; deeper ones are flattened.
	MaxDepth int
}

// Counts is what the preview shows.
type Counts struct {
	Folders int            `json:"folders"`
	Total   int            `json:"total"`
	New     int            `json:"new"`
	Tags    int            `json:"tags"`
	Skipped map[string]int `json:"skipped"`
}

// Plan is a cleaned import: only new, valid bookmarks.
type Plan struct {
	Format  string
	Folders [][]string
	Items   []Item
	Counts  Counts
}

// Plan applies the import rules to a parsed tree.
func (t *Tree) Plan(format string, opts Options) *Plan {
	if opts.MaxDepth <= 0 {
		opts.MaxDepth = DefaultMaxDepth
	}
	if opts.Now.IsZero() {
		opts.Now = time.Now().UTC()
	}
	plan := &Plan{Format: format, Counts: Counts{Skipped: map[string]int{}}}
	plan.Counts.Total = len(t.Items)

	folderSeen := map[string]bool{}
	addFolder := func(path []string) {
		for i := 1; i <= len(path); i++ {
			key := pathKey(path[:i])
			if !folderSeen[key] {
				folderSeen[key] = true
				plan.Folders = append(plan.Folders, append([]string(nil), path[:i]...))
			}
		}
	}
	for _, f := range t.Folders {
		addFolder(cleanPath(f, opts.MaxDepth))
	}

	seen := map[string]bool{}
	tagSet := map[string]bool{}
	for _, in := range t.Items {
		if len(plan.Items) >= MaxItems {
			plan.Counts.Skipped[SkipOverLimit]++
			continue
		}
		raw, reason := cleanURL(in.URL)
		if reason != "" {
			plan.Counts.Skipped[reason]++
			continue
		}
		key := model.NormalizeURL(raw)
		if opts.Existing[key] {
			plan.Counts.Skipped[SkipInVaultCopy]++
			continue
		}
		if seen[key] {
			plan.Counts.Skipped[SkipInFileCopy]++
			continue
		}
		seen[key] = true

		item := Item{
			Path:    cleanPath(in.Path, opts.MaxDepth),
			URL:     raw,
			Title:   truncate(cleanText(in.Title), MaxTitleRunes),
			Note:    truncate(strings.TrimSpace(stripControl(in.Note, true)), MaxNoteRunes),
			Tags:    cleanTags(in.Tags),
			AddedAt: cleanDate(in.AddedAt, opts.Now),
		}
		if item.Title == "" {
			item.Title = model.TitleFromURL(raw)
		}
		addFolder(item.Path)
		for _, tag := range item.Tags {
			tagSet[strings.ToLower(tag)] = true
		}
		plan.Items = append(plan.Items, item)
	}
	plan.Counts.New = len(plan.Items)
	plan.Counts.Folders = len(plan.Folders)
	plan.Counts.Tags = len(tagSet)
	for k, v := range plan.Counts.Skipped {
		if v == 0 {
			delete(plan.Counts.Skipped, k)
		}
	}
	return plan
}

func cleanURL(raw string) (string, string) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return "", SkipEmptyURL
	}
	u, err := url.Parse(raw)
	if err != nil {
		return "", SkipInvalidURL
	}
	scheme := strings.ToLower(u.Scheme)
	if scheme != "http" && scheme != "https" {
		return "", SkipBadScheme
	}
	if !model.ValidHTTPURL(raw) {
		return "", SkipInvalidURL
	}
	return raw, ""
}

// cleanPath trims names, replaces empty ones and flattens anything deeper than
// maxDepth into the deepest allowed level.
func cleanPath(path []string, maxDepth int) []string {
	if len(path) > maxDepth {
		path = path[:maxDepth]
	}
	out := make([]string, len(path))
	for i, name := range path {
		name = truncate(cleanText(name), MaxFolderName)
		if name == "" {
			name = "Unnamed"
		}
		out[i] = name
	}
	return out
}

func cleanTags(in []string) []string {
	var out []string
	seen := map[string]bool{}
	for _, tag := range in {
		tag = cleanText(tag)
		if tag == "" || len(tag) > MaxTagBytes {
			continue
		}
		key := strings.ToLower(tag)
		if seen[key] {
			continue
		}
		seen[key] = true
		out = append(out, tag)
		if len(out) == MaxTags {
			break
		}
	}
	return out
}

// cleanDate keeps a date between 1990 and a day from now; otherwise it is now.
func cleanDate(t, now time.Time) time.Time {
	if t.IsZero() || t.Year() < 1990 || t.After(now.Add(24*time.Hour)) {
		return now
	}
	return t.UTC()
}

func cleanText(s string) string {
	return strings.Join(strings.Fields(stripControl(s, false)), " ")
}

// stripControl drops control characters and invalid UTF-8. With keepNewlines,
// line breaks and tabs stay (notes).
func stripControl(s string, keepNewlines bool) string {
	if !utf8.ValidString(s) {
		s = strings.ToValidUTF8(s, "")
	}
	return strings.Map(func(r rune) rune {
		if unicode.IsControl(r) && !(keepNewlines && (r == '\n' || r == '\t')) {
			return -1
		}
		return r
	}, s)
}

func truncate(s string, max int) string {
	if utf8.RuneCountInString(s) <= max {
		return s
	}
	return string([]rune(s)[:max])
}
