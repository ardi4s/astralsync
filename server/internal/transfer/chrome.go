package transfer

import (
	"encoding/json"
)

func init() {
	register(&Format{
		ID:    "chrome-json",
		Label: "Chrome, Edge or Brave Bookmarks file (JSON)",
		Detect: func(data []byte) bool {
			keys := jsonObjectKeys(data)
			if !hasKeys(keys, "roots") {
				return false
			}
			var roots map[string]json.RawMessage
			return json.Unmarshal(keys["roots"], &roots) == nil && hasKeys(roots, "bookmark_bar")
		},
		Parse: parseChrome,
	})
}

type chromeNode struct {
	Type      string          `json:"type"`
	Name      string          `json:"name"`
	URL       string          `json:"url"`
	DateAdded json.RawMessage `json:"date_added"`
	Children  []chromeNode    `json:"children"`
}

// chromeEpochMicros is 1601-01-01 in Unix microseconds, the origin of Chrome's
// timestamps.
const chromeEpochMicros = 11644473600 * 1000000

func parseChrome(data []byte) (*Tree, error) {
	var file struct {
		Roots map[string]json.RawMessage `json:"roots"`
	}
	if err := json.Unmarshal(trimBOM(data), &file); err != nil {
		return nil, err
	}
	tree := &Tree{}
	seen := map[string]bool{}
	var walk func(n chromeNode, path []string)
	walk = func(n chromeNode, path []string) {
		for _, c := range n.Children {
			switch c.Type {
			case "folder":
				sub := append(append([]string(nil), path...), c.Name)
				tree.addFolder(seen, sub)
				walk(c, sub)
			case "url":
				item := Item{Path: append([]string(nil), path...), URL: c.URL, Title: c.Name}
				if v := rawInt(c.DateAdded); v > chromeEpochMicros {
					item.AddedAt = unixTime(v - chromeEpochMicros)
				}
				tree.Items = append(tree.Items, item)
			}
		}
	}
	// Fixed order so two runs give the same tree (maps are unordered).
	for _, key := range []string{"bookmark_bar", "other", "synced"} {
		raw, ok := file.Roots[key]
		if !ok {
			continue
		}
		var root chromeNode
		if err := json.Unmarshal(raw, &root); err != nil || root.Type != "folder" {
			continue
		}
		path := []string{root.Name}
		tree.addFolder(seen, path)
		walk(root, path)
	}
	return tree, nil
}
