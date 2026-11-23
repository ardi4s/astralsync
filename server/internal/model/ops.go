package model

// Operation types accepted by POST /api/sync/ops.
const (
	OpCreateFolder   = "createFolder"
	OpUpdateFolder   = "updateFolder"
	OpDeleteFolder   = "deleteFolder"
	OpCreateBookmark = "createBookmark"
	OpUpdateBookmark = "updateBookmark"
	OpDeleteBookmark = "deleteBookmark"
	OpReorder        = "reorder"
)

// Result statuses of one operation.
const (
	// OpApplied: the change was made (or, for a delete, the item was already gone).
	OpApplied = "applied"
	// OpMerged: a create matched an item that already exists and adopted it.
	OpMerged = "merged"
	// OpConflict: refused because the item was edited elsewhere since BaseVersion,
	// or because the change clashes with existing data. The edit wins.
	OpConflict = "conflict"
	// OpRejected: refused because it breaks a rule (a system folder, a loop).
	OpRejected = "rejected"
	// OpGone: the item to change no longer exists.
	OpGone = "gone"
)

// SyncOp is one change a device asks the server to make. Fields not used by an
// operation type are ignored.
type SyncOp struct {
	// ClientOpID is unique per device. Sending it again returns the stored result.
	ClientOpID string `json:"clientOpId"`
	Type       string `json:"type"`
	// ID is the server ID of the item to change.
	ID string `json:"id,omitempty"`
	// BaseVersion is the version of the item the device last saw. A delete whose
	// base is older than the current version is refused.
	BaseVersion *int `json:"baseVersion,omitempty"`

	Name  *string `json:"name,omitempty"`  // folders
	Title *string `json:"title,omitempty"` // bookmarks
	URL   *string `json:"url,omitempty"`   // bookmarks

	// ParentID is a folder's parent ("" for the top level); for reorder it is the
	// folder whose children are listed. ParentRef names an earlier createFolder
	// in the same batch by its ClientOpID, for a parent that has no ID yet.
	ParentID  *string `json:"parentId,omitempty"`
	ParentRef string  `json:"parentRef,omitempty"`
	// FolderID and FolderRef do the same for a bookmark's folder.
	FolderID  *string `json:"folderId,omitempty"`
	FolderRef string  `json:"folderRef,omitempty"`

	Position *int `json:"position,omitempty"`
	// Children lists a folder's children in their new order, for reorder.
	Children []OrderedChild `json:"children,omitempty"`
}

// OrderedChild identifies one child in a reorder.
type OrderedChild struct {
	Type string `json:"type"` // "folder" or "bookmark"
	ID   string `json:"id"`
}

// OpResult is what the server did with one operation.
type OpResult struct {
	ClientOpID string `json:"clientOpId"`
	Status     string `json:"status"`
	ID         string `json:"id,omitempty"`
	Version    int    `json:"version,omitempty"`
	// ParentID is the resulting parent folder (nil for a top-level folder).
	ParentID *string `json:"parentId,omitempty"`
	Position int     `json:"position"`
	Created  bool    `json:"created,omitempty"`
	// Moved counts the children a reorder repositioned.
	Moved int `json:"moved,omitempty"`
	// Stale reports that the item had changed since BaseVersion and the change
	// was applied anyway (last writer wins).
	Stale   bool   `json:"stale,omitempty"`
	Message string `json:"message,omitempty"`
	// Replayed marks a result returned from an earlier request with the same ClientOpID.
	Replayed bool `json:"replayed,omitempty"`
}

// OpsResponse is the reply to a batch.
type OpsResponse struct {
	Results []OpResult `json:"results"`
	// Cursor is the change-feed position after the batch.
	Cursor int64 `json:"cursor"`
}
