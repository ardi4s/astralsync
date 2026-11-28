package transfer

import "encoding/json"

func init() {
	register(&Format{
		ID:    "linkwarden-json",
		Label: "Linkwarden backup (JSON)",
		Detect: func(data []byte) bool {
			return hasKeys(jsonObjectKeys(data), "collections")
		},
		Parse: parseLinkwarden,
	})
}

func parseLinkwarden(data []byte) (*Tree, error) {
	var file struct {
		Collections []struct {
			ID       int64  `json:"id"`
			Name     string `json:"name"`
			ParentID *int64 `json:"parentId"`
			Links    []struct {
				Name        string `json:"name"`
				URL         string `json:"url"`
				Description string `json:"description"`
				CreatedAt   string `json:"createdAt"`
				Tags        []struct {
					Name string `json:"name"`
				} `json:"tags"`
			} `json:"links"`
		} `json:"collections"`
	}
	if err := json.Unmarshal(trimBOM(data), &file); err != nil {
		return nil, err
	}
	names := map[int64]string{}
	parents := map[int64]*int64{}
	for _, c := range file.Collections {
		names[c.ID] = c.Name
		parents[c.ID] = c.ParentID
	}
	pathOf := func(id int64) []string {
		var path []string
		for guard := 0; guard < 64; guard++ {
			name, ok := names[id]
			if !ok {
				break
			}
			path = append([]string{name}, path...)
			p := parents[id]
			if p == nil {
				break
			}
			id = *p
		}
		return path
	}
	tree := &Tree{}
	seen := map[string]bool{}
	for _, c := range file.Collections {
		path := pathOf(c.ID)
		tree.addFolder(seen, path)
		for _, l := range c.Links {
			item := Item{Path: path, URL: l.URL, Title: l.Name, Note: l.Description, AddedAt: isoTime(l.CreatedAt)}
			for _, t := range l.Tags {
				item.Tags = append(item.Tags, t.Name)
			}
			tree.Items = append(tree.Items, item)
		}
	}
	return tree, nil
}
