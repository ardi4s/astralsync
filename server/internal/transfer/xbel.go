package transfer

import (
	"bytes"
	"encoding/xml"
	"errors"
	"io"
	"strings"
	"time"
)

func init() {
	register(&Format{
		ID:    "xbel",
		Label: "XBEL (Floccus and others)",
		Detect: func(data []byte) bool {
			return strings.Contains(head(data, 4096), "<xbel")
		},
		Parse: parseXBEL,
	})
}

// parseXBEL reads XBEL 1.0 with Go's strict decoder. The decoder never loads a
// DTD or an external entity, and an entity it does not know is an error.
func parseXBEL(data []byte) (*Tree, error) {
	dec := xml.NewDecoder(bytes.NewReader(trimBOM(data)))
	dec.Strict = true
	tree := &Tree{}
	seen := map[string]bool{}

	type frame struct {
		name  string
		path  []string // folder path while inside <folder>
		item  *Item    // set while inside <bookmark>
		field string   // "title" or "desc" being read
		text  strings.Builder
	}
	var stack []*frame
	path := []string{}

	for {
		tok, err := dec.Token()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return nil, err
		}
		switch t := tok.(type) {
		case xml.StartElement:
			f := &frame{name: t.Name.Local}
			switch t.Name.Local {
			case "folder":
				f.path = append([]string(nil), path...)
				path = append(path, "") // name arrives with <title>
			case "bookmark":
				item := Item{Path: append([]string(nil), path...)}
				for _, a := range t.Attr {
					switch a.Name.Local {
					case "href":
						item.URL = strings.TrimSpace(a.Value)
					case "added":
						item.AddedAt = parseXBELDate(a.Value)
					}
				}
				f.item = &item
			case "title", "desc":
				f.field = t.Name.Local
			}
			stack = append(stack, f)
		case xml.CharData:
			if n := len(stack); n > 0 && stack[n-1].field != "" {
				stack[n-1].text.Write(t)
			}
		case xml.EndElement:
			n := len(stack)
			if n == 0 {
				continue
			}
			f := stack[n-1]
			stack = stack[:n-1]
			parent := (*frame)(nil)
			if len(stack) > 0 {
				parent = stack[len(stack)-1]
			}
			switch f.name {
			case "title", "desc":
				value := strings.Join(strings.Fields(f.text.String()), " ")
				if parent == nil {
					continue
				}
				switch {
				case parent.item != nil && f.name == "title":
					parent.item.Title = value
				case parent.item != nil && f.name == "desc":
					parent.item.Note = value
				case parent.name == "folder" && f.name == "title":
					path[len(path)-1] = value
					tree.addFolder(seen, path)
				}
			case "bookmark":
				if f.item != nil {
					tree.Items = append(tree.Items, *f.item)
				}
			case "folder":
				path = path[:len(path)-1]
			}
		}
	}
	return tree, nil
}

func parseXBELDate(s string) time.Time {
	s = strings.TrimSpace(s)
	for _, layout := range []string{time.RFC3339, "2006-01-02T15:04:05", "2006-01-02"} {
		if t, err := time.Parse(layout, s); err == nil {
			return t.UTC()
		}
	}
	return time.Time{}
}
