package transfer

import (
	"encoding/json"
	"strings"
)

func init() {
	register(&Format{
		ID:    "pinboard-json",
		Label: "Pinboard export (JSON)",
		Detect: func(data []byte) bool {
			return hasKeys(jsonFirstElementKeys(data), "href", "description")
		},
		Parse: parsePinboard,
	})
	register(&Format{
		ID:    "omnivore-json",
		Label: "Omnivore export (JSON)",
		Detect: func(data []byte) bool {
			return hasKeys(jsonFirstElementKeys(data), "url", "savedAt")
		},
		Parse: parseOmnivore,
	})
}

func parsePinboard(data []byte) (*Tree, error) {
	var posts []struct {
		Href        string `json:"href"`
		Description string `json:"description"` // Pinboard's title
		Extended    string `json:"extended"`    // Pinboard's note
		Tags        string `json:"tags"`        // separated by spaces
		Time        string `json:"time"`
	}
	if err := json.Unmarshal(trimBOM(data), &posts); err != nil {
		return nil, err
	}
	tree := &Tree{}
	for _, p := range posts {
		tree.Items = append(tree.Items, Item{
			URL: p.Href, Title: p.Description, Note: p.Extended,
			Tags: strings.Fields(p.Tags), AddedAt: isoTime(p.Time),
		})
	}
	return tree, nil
}

func parseOmnivore(data []byte) (*Tree, error) {
	var posts []struct {
		Title   string            `json:"title"`
		URL     string            `json:"url"`
		Labels  []json.RawMessage `json:"labels"`
		SavedAt string            `json:"savedAt"`
	}
	if err := json.Unmarshal(trimBOM(data), &posts); err != nil {
		return nil, err
	}
	tree := &Tree{}
	for _, p := range posts {
		item := Item{URL: p.URL, Title: p.Title, AddedAt: isoTime(p.SavedAt)}
		for _, raw := range p.Labels {
			var name string
			if json.Unmarshal(raw, &name) == nil {
				item.Tags = append(item.Tags, name)
				continue
			}
			var obj struct {
				Name string `json:"name"`
			}
			if json.Unmarshal(raw, &obj) == nil {
				item.Tags = append(item.Tags, obj.Name)
			}
		}
		tree.Items = append(tree.Items, item)
	}
	return tree, nil
}
