package transfer

import (
	"bytes"
	"strconv"
	"strings"

	"golang.org/x/net/html"
	"golang.org/x/net/html/atom"
)

func init() {
	register(&Format{
		ID:    "netscape-html",
		Label: "Bookmarks HTML (Netscape)",
		Detect: func(data []byte) bool {
			h := head(data, 4096)
			if strings.Contains(h, "netscape-bookmark-file-1") {
				return true
			}
			return strings.Contains(h, "<dl") && strings.Contains(h, "<dt") && strings.Contains(h, "href=")
		},
		Parse: parseNetscape,
	})
}

func parseNetscape(data []byte) (*Tree, error) {
	doc, err := html.Parse(bytes.NewReader(trimBOM(data)))
	if err != nil {
		return nil, err
	}
	root := findDL(doc)
	tree := &Tree{}
	if root == nil {
		return tree, nil
	}
	w := &netscapeWalker{tree: tree, seen: map[string]bool{}}
	w.list(root, nil)
	return tree, nil
}

func findDL(n *html.Node) *html.Node {
	if n.Type == html.ElementNode && n.DataAtom == atom.Dl {
		return n
	}
	for c := n.FirstChild; c != nil; c = c.NextSibling {
		if found := findDL(c); found != nil {
			return found
		}
	}
	return nil
}

type netscapeWalker struct {
	tree *Tree
	seen map[string]bool
}

// list walks the children of one <DL>. Browsers nest a folder's <DL> inside its
// <DT>; some exporters put it right after the <DT>. Both are read.
func (w *netscapeWalker) list(dl *html.Node, path []string) {
	var pending []string
	hasPending := false
	last := -1 // index of the last bookmark, for a following <DD> description
	for c := dl.FirstChild; c != nil; c = c.NextSibling {
		if c.Type != html.ElementNode {
			continue
		}
		switch c.DataAtom {
		case atom.Dt:
			last = -1
			hasPending = false
			if h3 := child(c, atom.H3); h3 != nil {
				sub := append(append([]string(nil), path...), text(h3))
				w.tree.addFolder(w.seen, sub)
				if inner := child(c, atom.Dl); inner != nil {
					w.list(inner, sub)
				} else {
					pending, hasPending = sub, true
				}
				continue
			}
			if a := child(c, atom.A); a != nil {
				w.tree.Items = append(w.tree.Items, netscapeItem(a, path))
				last = len(w.tree.Items) - 1
			}
		case atom.Dd:
			if last >= 0 && w.tree.Items[last].Note == "" {
				w.tree.Items[last].Note = text(c)
			}
			last = -1
		case atom.Dl:
			if hasPending {
				w.list(c, pending)
				hasPending = false
			} else {
				w.list(c, path)
			}
		}
	}
}

func netscapeItem(a *html.Node, path []string) Item {
	item := Item{Path: append([]string(nil), path...), Title: text(a)}
	var added string
	for _, attr := range a.Attr {
		switch attr.Key {
		case "href":
			item.URL = strings.TrimSpace(attr.Val)
		case "add_date":
			added = attr.Val
		case "tags":
			item.Tags = splitList(attr.Val, ",")
		case "description":
			item.Note = strings.TrimSpace(attr.Val)
		}
	}
	if n, err := strconv.ParseInt(strings.TrimSpace(added), 10, 64); err == nil {
		item.AddedAt = unixTime(n)
	}
	return item
}

func child(n *html.Node, a atom.Atom) *html.Node {
	for c := n.FirstChild; c != nil; c = c.NextSibling {
		if c.Type == html.ElementNode && c.DataAtom == a {
			return c
		}
	}
	return nil
}

// text returns the text inside n with runs of whitespace collapsed.
func text(n *html.Node) string {
	var b strings.Builder
	var walk func(*html.Node)
	walk = func(n *html.Node) {
		if n.Type == html.TextNode {
			b.WriteString(n.Data)
			return
		}
		// A nested <DL> belongs to a folder, not to this node's text.
		if n.Type == html.ElementNode && n.DataAtom == atom.Dl {
			return
		}
		for c := n.FirstChild; c != nil; c = c.NextSibling {
			walk(c)
		}
	}
	walk(n)
	return strings.Join(strings.Fields(b.String()), " ")
}

func splitList(s, sep string) []string {
	var out []string
	for _, part := range strings.Split(s, sep) {
		if part = strings.TrimSpace(part); part != "" {
			out = append(out, part)
		}
	}
	return out
}
