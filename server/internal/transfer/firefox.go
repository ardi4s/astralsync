package transfer

import (
	"encoding/json"
	"strings"
)

func init() {
	register(&Format{
		ID:    "firefox-json",
		Label: "Firefox bookmarks backup (JSON)",
		Detect: func(data []byte) bool {
			return strings.Contains(head(data, 8192), "text/x-moz-place")
		},
		Parse: parseFirefox,
	})
}

type firefoxNode struct {
	Title     string          `json:"title"`
	Type      string          `json:"type"`
	URI       string          `json:"uri"`
	Tags      string          `json:"tags"`
	DateAdded json.RawMessage `json:"dateAdded"`
	Annos     []struct {
		Name  string `json:"name"`
		Value string `json:"value"`
	} `json:"annos"`
	Children []firefoxNode `json:"children"`
}

func parseFirefox(data []byte) (*Tree, error) {
	var root firefoxNode
	if err := json.Unmarshal(trimBOM(data), &root); err != nil {
		return nil, err
	}
	tree := &Tree{}
	seen := map[string]bool{}
	var walk func(n firefoxNode, path []string)
	walk = func(n firefoxNode, path []string) {
		for _, c := range n.Children {
			switch c.Type {
			case "text/x-moz-place-container":
				sub := append(append([]string(nil), path...), c.Title)
				tree.addFolder(seen, sub)
				walk(c, sub)
			case "text/x-moz-place":
				item := Item{
					Path:    append([]string(nil), path...),
					URL:     strings.TrimSpace(c.URI),
					Title:   c.Title,
					Tags:    splitList(c.Tags, ","),
					AddedAt: unixTime(rawInt(c.DateAdded)),
				}
				for _, a := range c.Annos {
					if a.Name == "bookmarkProperties/description" {
						item.Note = a.Value
					}
				}
				tree.Items = append(tree.Items, item)
			}
		}
	}
	// The root node itself ("placesRoot") has no folder of its own.
	walk(root, nil)
	return tree, nil
}
