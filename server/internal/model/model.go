package model

import (
	"net/url"
	"strings"
	"time"
)

type Owner struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Email string `json:"email,omitempty"`
}

type Folder struct {
	ID         string  `json:"id"`
	Name       string  `json:"name"`
	ParentID   *string `json:"parentId"`
	SystemKind string  `json:"systemKind"`
	Position   int     `json:"position"`
	Version    int     `json:"version"`
	Count      int     `json:"count"`
}

type Tag struct {
	Name   string `json:"name"`
	Source string `json:"source"`
}

// TagCount is a tag and the number of live bookmarks that carry it.
type TagCount struct {
	Name  string `json:"name"`
	Count int    `json:"count"`
}

type Bookmark struct {
	ID    string `json:"id"`
	Title string `json:"title"`
	URL   string `json:"url"`
	// SiteName is the short name of the site ("Exness" for my.exness.com, or the
	// address itself for an IP). The phone draws it on a bookmark without a cover.
	SiteName    string `json:"siteName"`
	Description string `json:"description"`
	FaviconURL  string `json:"faviconUrl"`
	CoverURL    string `json:"coverUrl"`
	FolderID    string `json:"folderId"`
	FolderName  string `json:"folderName"`
	Tags        []Tag  `json:"tags"`
	CreatedAt   string `json:"createdAt"`
	UpdatedAt   string `json:"updatedAt"`
	Version     int    `json:"version"`
	// Position orders this bookmark among its folder's children.
	Position int `json:"position"`
	// DeviceID and DeviceName name the paired browser that first saved this
	// bookmark (a sync, a quick save, or Promote from its history or tabs).
	// Both are empty for bookmarks added in the dashboard or by the share target.
	DeviceID   string `json:"deviceId"`
	DeviceName string `json:"deviceName"`
}

// DeletedBookmark is a bookmark in "Recently deleted".
type DeletedBookmark struct {
	ID         string `json:"id"`
	Title      string `json:"title"`
	URL        string `json:"url"`
	DeletedAt  string `json:"deletedAt"`
	FolderName string `json:"folderName"`
	// FolderExists is false when the old folder is gone; a restore then lands in Stash.
	FolderExists bool `json:"folderExists"`
}

type HistoryEvent struct {
	ID         string `json:"id"`
	URL        string `json:"url"`
	Title      string `json:"title"`
	VisitedAt  string `json:"visitedAt"`
	DeviceID   string `json:"deviceId"`
	DeviceName string `json:"deviceName"`
	// Bookmarked is true when a live bookmark already has this address.
	Bookmarked bool `json:"bookmarked"`
}

type ActiveTab struct {
	ID         string `json:"id"`
	URL        string `json:"url"`
	Title      string `json:"title"`
	DeviceID   string `json:"deviceId"`
	DeviceName string `json:"deviceName"`
	LastSeenAt string `json:"lastSeenAt"`
	Active     bool   `json:"active"`
	// Bookmarked is true when a live bookmark already has this address.
	Bookmarked bool `json:"bookmarked"`
}

type Device struct {
	ID           string      `json:"id"`
	Name         string      `json:"name"`
	Browser      string      `json:"browser"`
	Platform     string      `json:"platform"`
	LastSeenAt   *string     `json:"lastSeenAt"`
	Online       bool        `json:"online"`
	Capabilities []string    `json:"capabilities"`
	Sync         *DeviceSync `json:"sync,omitempty"`
}

// DeviceSync is what a browser last reported about its bookmark sync. Counts
// only: no titles, URLs or tree contents ever reach the server this way.
type DeviceSync struct {
	// Strategy is "merge", "upload" or "download".
	Strategy   string `json:"strategy"`
	NotifyOnly bool   `json:"notifyOnly"`
	// Pending counts changes waiting to be applied (notify-only or review).
	Pending int `json:"pending"`
	// Ignored counts bookmarks the browser leaves out of sync.
	Ignored     int    `json:"ignored"`
	NeedsReview bool   `json:"needsReview"`
	ReportedAt  string `json:"reportedAt"`
}

type OverviewCounts struct {
	Bookmarks int `json:"bookmarks"`
	History   int `json:"history"`
	Tabs      int `json:"tabs"`
	Devices   int `json:"devices"`
}

type Overview struct {
	Counts          OverviewCounts `json:"counts"`
	RecentBookmarks []Bookmark     `json:"recentBookmarks"`
	RecentHistory   []HistoryEvent `json:"recentHistory"`
	Devices         []Device       `json:"devices"`
	LastSyncAt      *string        `json:"lastSyncAt"`
}

type Session struct {
	ID        string
	OwnerID   string
	Owner     Owner
	CSRFToken string
	ExpiresAt time.Time
}

type DevicePrincipal struct {
	Owner  Owner
	Device Device
}

type PairResult struct {
	Device Device `json:"device"`
	APIKey string `json:"apiKey"`
}

type HistoryInput struct {
	URL       string
	Title     string
	VisitedAt time.Time
}

type TabInput struct {
	URL    string
	Title  string
	Active bool
}

type SyncSnapshot struct {
	Bookmarks  []Bookmark `json:"bookmarks"`
	Folders    []Folder   `json:"folders"`
	Cursor     int64      `json:"cursor"`
	ServerTime string     `json:"serverTime"`
}

func Now() string {
	return time.Now().UTC().Format(time.RFC3339)
}

func ValidHTTPURL(raw string) bool {
	if raw == "" || len(raw) > 8192 {
		return false
	}
	u, err := url.Parse(raw)
	if err != nil {
		return false
	}
	return (u.Scheme == "http" || u.Scheme == "https") && u.Host != ""
}

// NormalizeURL is used for dedupe only. It lowercases the host, drops
// fragments and default ports, and removes a trailing slash from non-root
// paths. The original URL is still stored and displayed.
func NormalizeURL(raw string) string {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil {
		return strings.TrimSpace(raw)
	}
	u.Scheme = strings.ToLower(u.Scheme)
	u.Host = strings.ToLower(u.Host)
	u.Fragment = ""
	if (u.Scheme == "http" && strings.HasSuffix(u.Host, ":80")) ||
		(u.Scheme == "https" && strings.HasSuffix(u.Host, ":443")) {
		u.Host = u.Hostname()
	}
	// "https://example.com" and "https://example.com/" are the same address.
	if u.Path == "" {
		u.Path = "/"
	}
	if u.Path != "/" {
		u.Path = strings.TrimSuffix(u.Path, "/")
	}
	return u.String()
}

func TitleFromURL(raw string) string {
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" {
		return "Untitled bookmark"
	}
	return strings.TrimPrefix(u.Host, "www.")
}
