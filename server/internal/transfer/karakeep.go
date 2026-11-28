package transfer

import "encoding/json"

func init() {
	register(&Format{
		ID:    "karakeep-json",
		Label: "Karakeep (Hoarder) export (JSON)",
		Detect: func(data []byte) bool {
			keys := jsonObjectKeys(data)
			if !hasKeys(keys, "bookmarks") {
				return false
			}
			var list []map[string]json.RawMessage
			if json.Unmarshal(keys["bookmarks"], &list) != nil {
				return false
			}
			// A Karakeep bookmark always has "content"; an empty export is
			// recognised by its "lists" key.
			if len(list) == 0 {
				return hasKeys(keys, "lists")
			}
			return hasKeys(list[0], "content")
		},
		Parse: parseKarakeep,
	})
}

func parseKarakeep(data []byte) (*Tree, error) {
	var file struct {
		Bookmarks []struct {
			CreatedAt int64    `json:"createdAt"`
			Title     *string  `json:"title"`
			Tags      []string `json:"tags"`
			Lists     []string `json:"lists"`
			Note      *string  `json:"note"`
			Content   *struct {
				Type string `json:"type"`
				URL  string `json:"url"`
			} `json:"content"`
		} `json:"bookmarks"`
		Lists []struct {
			ID       string  `json:"id"`
			Name     string  `json:"name"`
			Type     string  `json:"type"`
			ParentID *string `json:"parentId"`
		} `json:"lists"`
	}
	if err := json.Unmarshal(trimBOM(data), &file); err != nil {
		return nil, err
	}
	names := map[string]string{}
	parents := map[string]*string{}
	for _, l := range file.Lists {
		if l.Type == "smart" {
			continue
		}
		names[l.ID] = l.Name
		parents[l.ID] = l.ParentID
	}
	pathOf := func(id string) []string {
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
	for _, l := range file.Lists {
		if _, ok := names[l.ID]; ok {
			tree.addFolder(seen, pathOf(l.ID))
		}
	}
	for _, b := range file.Bookmarks {
		// Text notes have no address; Plan counts them as skipped.
		item := Item{Tags: b.Tags, AddedAt: unixTime(b.CreatedAt)}
		if b.Content != nil && b.Content.Type == "link" {
			item.URL = b.Content.URL
		}
		if b.Title != nil {
			item.Title = *b.Title
		}
		if b.Note != nil {
			item.Note = *b.Note
		}
		// A bookmark can sit in several lists; AstralSync has one folder per
		// bookmark, so the first manual list wins.
		for _, id := range b.Lists {
			if _, ok := names[id]; ok {
				item.Path = pathOf(id)
				break
			}
		}
		tree.Items = append(tree.Items, item)
	}
	return tree, nil
}
