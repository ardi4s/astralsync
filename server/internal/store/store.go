package store

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"math/big"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	_ "modernc.org/sqlite"

	"github.com/astralsync/astralsync/server/internal/model"
)

var (
	ErrNotFound = errors.New("not found")
	ErrExpired  = errors.New("expired")
	ErrConflict = errors.New("conflict")
)

type Store struct {
	db *sql.DB
}

func Open(path string) (*Store, error) {
	dsn := "file:" + path + "?_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)&_pragma=foreign_keys(1)"
	if path == ":memory:" {
		dsn = "file:astralsync?mode=memory&cache=shared&_pragma=busy_timeout(5000)&_pragma=foreign_keys(1)"
	} else if dir := filepath.Dir(path); dir != "." {
		if err := os.MkdirAll(dir, 0o750); err != nil {
			return nil, fmt.Errorf("create database directory: %w", err)
		}
	}

	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	db.SetMaxIdleConns(1)
	db.SetConnMaxLifetime(0)

	if err := db.Ping(); err != nil {
		_ = db.Close()
		return nil, err
	}
	return &Store{db: db}, nil
}

func (s *Store) Close() error { return s.db.Close() }

func (s *Store) Ping(ctx context.Context) error { return s.db.PingContext(ctx) }

func (s *Store) Migrate(ctx context.Context) error {
	const schema = `
CREATE TABLE IF NOT EXISTS owners (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  csrf_token TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  last_seen_at TEXT
);
CREATE INDEX IF NOT EXISTS sessions_hash_idx ON sessions(token_hash);

CREATE TABLE IF NOT EXISTS folders (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  parent_id TEXT,
  name TEXT NOT NULL,
  system_kind TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS folders_owner_idx ON folders(owner_id, position);

CREATE TABLE IF NOT EXISTS bookmarks (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  folder_id TEXT NOT NULL REFERENCES folders(id),
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  normalized_url TEXT NOT NULL,
  description TEXT,
  favicon_url TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS bookmarks_owner_norm_idx
  ON bookmarks(owner_id, normalized_url) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS bookmarks_owner_folder_idx ON bookmarks(owner_id, folder_id, position);

CREATE TABLE IF NOT EXISTS bookmark_tags (
  bookmark_id TEXT NOT NULL REFERENCES bookmarks(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL,
  name TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual',
  PRIMARY KEY (bookmark_id, name)
);
CREATE INDEX IF NOT EXISTS bookmark_tags_owner_idx ON bookmark_tags(owner_id, name);

CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  browser TEXT NOT NULL DEFAULT '',
  platform TEXT NOT NULL DEFAULT '',
  api_key_hash TEXT UNIQUE,
  api_key_prefix TEXT,
  last_seen_at TEXT,
  created_at TEXT NOT NULL,
  revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS devices_owner_idx ON devices(owner_id);

CREATE TABLE IF NOT EXISTS history_events (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  normalized_url TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  visited_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS history_owner_time_idx ON history_events(owner_id, visited_at DESC);

CREATE TABLE IF NOT EXISTS tabs (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  title TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS tabs_owner_seen_idx ON tabs(owner_id, last_seen_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS tabs_device_url_idx ON tabs(device_id, url);

CREATE TABLE IF NOT EXISTS pairing_codes (
  code TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_changes (
  cursor INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  operation TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sync_changes_owner_cursor_idx ON sync_changes(owner_id, cursor);
`
	if _, err := s.db.ExecContext(ctx, schema); err != nil {
		return err
	}

	// Upgrade databases created before history dedupe existed.
	if err := s.ensureColumn(ctx, "history_events", "normalized_url", "TEXT NOT NULL DEFAULT ''"); err != nil {
		return err
	}
	if _, err := s.db.ExecContext(ctx, `
		UPDATE history_events SET normalized_url = url
		WHERE normalized_url = '';
		CREATE UNIQUE INDEX IF NOT EXISTS history_device_norm_time_idx
			ON history_events(device_id, normalized_url, visited_at);
	`); err != nil {
		return err
	}
	return nil
}

func (s *Store) ensureColumn(ctx context.Context, table, column, definition string) error {
	rows, err := s.db.QueryContext(ctx, `PRAGMA table_info(`+table+`)`)
	if err != nil {
		return err
	}
	defer rows.Close()

	for rows.Next() {
		var cid int
		var name, kind string
		var notNull, primaryKey int
		var defaultValue any
		if err := rows.Scan(&cid, &name, &kind, &notNull, &defaultValue, &primaryKey); err != nil {
			return err
		}
		if name == column {
			return nil
		}
	}
	if err := rows.Err(); err != nil {
		return err
	}
	_, err = s.db.ExecContext(ctx, `ALTER TABLE `+table+` ADD COLUMN `+column+` `+definition)
	return err
}

func (s *Store) Owner(ctx context.Context) (model.Owner, error) {
	var owner model.Owner
	err := s.db.QueryRowContext(ctx, `SELECT id, name FROM owners ORDER BY created_at LIMIT 1`).
		Scan(&owner.ID, &owner.Name)
	if errors.Is(err, sql.ErrNoRows) {
		return model.Owner{}, ErrNotFound
	}
	return owner, err
}

func (s *Store) CreateSession(ctx context.Context, ownerID, tokenHash, csrf string, expiresAt time.Time) (string, error) {
	id := newID()
	_, err := s.db.ExecContext(ctx,
		`INSERT INTO sessions (id, owner_id, token_hash, csrf_token, created_at, expires_at, last_seen_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		id, ownerID, tokenHash, csrf, model.Now(), expiresAt.UTC().Format(time.RFC3339), model.Now(),
	)
	return id, err
}

func (s *Store) SessionByHash(ctx context.Context, hash string) (model.Session, error) {
	var session model.Session
	var expires string
	err := s.db.QueryRowContext(ctx, `
		SELECT s.id, s.owner_id, o.name, s.csrf_token, s.expires_at
		FROM sessions s JOIN owners o ON o.id = s.owner_id
		WHERE s.token_hash = ?`, hash).
		Scan(&session.ID, &session.OwnerID, &session.Owner.Name, &session.CSRFToken, &expires)
	if errors.Is(err, sql.ErrNoRows) {
		return model.Session{}, ErrNotFound
	}
	if err != nil {
		return model.Session{}, err
	}
	session.Owner.ID = session.OwnerID
	expiresAt, parseErr := time.Parse(time.RFC3339, expires)
	if parseErr != nil || time.Now().After(expiresAt) {
		return model.Session{}, ErrExpired
	}
	session.ExpiresAt = expiresAt
	return session, nil
}

func (s *Store) DeleteSessionByHash(ctx context.Context, hash string) error {
	_, err := s.db.ExecContext(ctx, `DELETE FROM sessions WHERE token_hash = ?`, hash)
	return err
}

func (s *Store) DeleteSessionByID(ctx context.Context, id string) error {
	_, err := s.db.ExecContext(ctx, `DELETE FROM sessions WHERE id = ?`, id)
	return err
}

func (s *Store) DeviceByAPIKeyHash(ctx context.Context, hash string) (model.DevicePrincipal, error) {
	var principal model.DevicePrincipal
	var lastSeen sql.NullString
	err := s.db.QueryRowContext(ctx, `
		SELECT d.id, d.owner_id, o.name, d.name, d.browser, d.platform, d.last_seen_at
		FROM devices d JOIN owners o ON o.id = d.owner_id
		WHERE d.api_key_hash = ? AND d.revoked_at IS NULL`, hash).
		Scan(&principal.Device.ID, &principal.Owner.ID, &principal.Owner.Name,
			&principal.Device.Name, &principal.Device.Browser, &principal.Device.Platform, &lastSeen)
	if errors.Is(err, sql.ErrNoRows) {
		return model.DevicePrincipal{}, ErrNotFound
	}
	if err != nil {
		return model.DevicePrincipal{}, err
	}
	if lastSeen.Valid {
		principal.Device.LastSeenAt = &lastSeen.String
	}
	principal.Device.Online = online(lastSeen)
	principal.Device.Capabilities = capabilities()
	return principal, nil
}

func (s *Store) TouchDevice(ctx context.Context, id string) {
	_, _ = s.db.ExecContext(ctx, `UPDATE devices SET last_seen_at = ? WHERE id = ?`, model.Now(), id)
}

func (s *Store) Folders(ctx context.Context, ownerID string) ([]model.Folder, error) {
	rows, err := s.db.QueryContext(ctx, `
		SELECT f.id, f.name, f.parent_id, f.system_kind,
		       (SELECT COUNT(*) FROM bookmarks b WHERE b.folder_id = f.id AND b.deleted_at IS NULL)
		FROM folders f
		WHERE f.owner_id = ? AND f.deleted_at IS NULL
		ORDER BY f.position, f.name`, ownerID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var folders []model.Folder
	for rows.Next() {
		var folder model.Folder
		var parent sql.NullString
		if err := rows.Scan(&folder.ID, &folder.Name, &parent, &folder.SystemKind, &folder.Count); err != nil {
			return nil, err
		}
		if parent.Valid {
			folder.ParentID = &parent.String
		}
		folders = append(folders, folder)
	}
	return folders, rows.Err()
}

func (s *Store) folderIDByKind(ctx context.Context, ownerID, kind string) (string, error) {
	var id string
	err := s.db.QueryRowContext(ctx,
		`SELECT id FROM folders WHERE owner_id = ? AND system_kind = ? AND deleted_at IS NULL LIMIT 1`,
		ownerID, kind).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrNotFound
	}
	return id, err
}

func (s *Store) resolveFolder(ctx context.Context, ownerID, folderID string) (string, error) {
	if folderID == "" || folderID == "inbox" {
		return s.folderIDByKind(ctx, ownerID, "inbox")
	}
	var id string
	err := s.db.QueryRowContext(ctx,
		`SELECT id FROM folders WHERE id = ? AND owner_id = ? AND deleted_at IS NULL`,
		folderID, ownerID).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrNotFound
	}
	return id, err
}

func (s *Store) ListBookmarks(ctx context.Context, ownerID, query, folderID string) ([]model.Bookmark, error) {
	folderFilter := ""
	args := []any{ownerID}
	if folderID != "" {
		resolved, err := s.resolveFolder(ctx, ownerID, folderID)
		if err != nil {
			return nil, err
		}
		folderFilter = " AND b.folder_id = ?"
		args = append(args, resolved)
	}

	search := ""
	if trimmed := strings.TrimSpace(query); trimmed != "" {
		like := "%" + strings.ToLower(trimmed) + "%"
		search = ` AND (LOWER(b.title) LIKE ? OR LOWER(b.url) LIKE ? OR EXISTS (
			SELECT 1 FROM bookmark_tags t
			WHERE t.bookmark_id = b.id AND LOWER(t.name) LIKE ?
		))`
		args = append(args, like, like, like)
	}
	args = append(args, 500)

	rows, err := s.db.QueryContext(ctx, `
		SELECT b.id, b.title, b.url, b.folder_id, f.name, b.created_at, b.updated_at, b.version
		FROM bookmarks b JOIN folders f ON f.id = b.folder_id
		WHERE b.owner_id = ? AND b.deleted_at IS NULL`+folderFilter+search+`
		ORDER BY b.updated_at DESC, b.created_at DESC
		LIMIT ?`, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	bookmarks := make([]model.Bookmark, 0)
	for rows.Next() {
		bookmark, err := scanBookmark(rows)
		if err != nil {
			return nil, err
		}
		bookmarks = append(bookmarks, bookmark)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	for i := range bookmarks {
		tags, err := s.tags(ctx, bookmarks[i].ID)
		if err != nil {
			return nil, err
		}
		bookmarks[i].Tags = tags
	}
	return bookmarks, nil
}

func (s *Store) GetBookmark(ctx context.Context, ownerID, id string) (model.Bookmark, error) {
	row := s.db.QueryRowContext(ctx, `
		SELECT b.id, b.title, b.url, b.folder_id, f.name, b.created_at, b.updated_at, b.version
		FROM bookmarks b JOIN folders f ON f.id = b.folder_id
		WHERE b.id = ? AND b.owner_id = ? AND b.deleted_at IS NULL`, id, ownerID)
	bookmark, err := scanBookmark(row)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return model.Bookmark{}, ErrNotFound
		}
		return model.Bookmark{}, err
	}
	tags, err := s.tags(ctx, bookmark.ID)
	if err != nil {
		return model.Bookmark{}, err
	}
	bookmark.Tags = tags
	return bookmark, nil
}

func (s *Store) CreateBookmark(ctx context.Context, ownerID, folderID, title, rawURL, normalized string) (model.Bookmark, bool, error) {
	title = strings.TrimSpace(title)
	if title == "" {
		title = model.TitleFromURL(rawURL)
	}
	if len(title) > 1024 {
		title = title[:1024]
	}

	var existingID string
	err := s.db.QueryRowContext(ctx,
		`SELECT id FROM bookmarks WHERE owner_id = ? AND normalized_url = ? AND deleted_at IS NULL`,
		ownerID, normalized).Scan(&existingID)
	if err == nil {
		bookmark, err := s.GetBookmark(ctx, ownerID, existingID)
		return bookmark, false, err
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return model.Bookmark{}, false, err
	}

	resolvedFolder, err := s.resolveFolder(ctx, ownerID, folderID)
	if err != nil {
		return model.Bookmark{}, false, err
	}

	var position int
	_ = s.db.QueryRowContext(ctx,
		`SELECT COALESCE(MAX(position), 0) + 1 FROM bookmarks WHERE owner_id = ? AND folder_id = ?`,
		ownerID, resolvedFolder).Scan(&position)

	id := newID()
	now := model.Now()
	_, err = s.db.ExecContext(ctx, `
		INSERT INTO bookmarks
			(id, owner_id, folder_id, title, url, normalized_url, position, version, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
		id, ownerID, resolvedFolder, title, rawURL, normalized, position, now, now)
	if err != nil {
		if strings.Contains(err.Error(), "UNIQUE constraint failed") {
			bookmark, getErr := s.GetBookmarkByNormalized(ctx, ownerID, normalized)
			return bookmark, false, getErr
		}
		return model.Bookmark{}, false, err
	}

	_, _ = s.db.ExecContext(ctx, `
		INSERT INTO sync_changes (owner_id, entity_type, entity_id, operation, version, created_at)
		VALUES (?, 'bookmark', ?, 'create', 1, ?)`, ownerID, id, now)

	bookmark, err := s.GetBookmark(ctx, ownerID, id)
	return bookmark, true, err
}

func (s *Store) GetBookmarkByNormalized(ctx context.Context, ownerID, normalized string) (model.Bookmark, error) {
	var id string
	err := s.db.QueryRowContext(ctx,
		`SELECT id FROM bookmarks WHERE owner_id = ? AND normalized_url = ? AND deleted_at IS NULL`,
		ownerID, normalized).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return model.Bookmark{}, ErrNotFound
	}
	if err != nil {
		return model.Bookmark{}, err
	}
	return s.GetBookmark(ctx, ownerID, id)
}

func (s *Store) tags(ctx context.Context, bookmarkID string) ([]model.Tag, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT name, source FROM bookmark_tags WHERE bookmark_id = ? ORDER BY name`, bookmarkID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	tags := make([]model.Tag, 0)
	for rows.Next() {
		var tag model.Tag
		if err := rows.Scan(&tag.Name, &tag.Source); err != nil {
			return nil, err
		}
		tags = append(tags, tag)
	}
	return tags, rows.Err()
}

func (s *Store) Overview(ctx context.Context, ownerID string) (model.Overview, error) {
	var overview model.Overview
	overview.Counts = model.OverviewCounts{}

	if err := s.db.QueryRowContext(ctx,
		`SELECT COUNT(*) FROM bookmarks WHERE owner_id = ? AND deleted_at IS NULL`, ownerID).
		Scan(&overview.Counts.Bookmarks); err != nil {
		return overview, err
	}
	if err := s.db.QueryRowContext(ctx,
		`SELECT COUNT(*) FROM history_events WHERE owner_id = ?`, ownerID).
		Scan(&overview.Counts.History); err != nil {
		return overview, err
	}
	if err := s.db.QueryRowContext(ctx,
		`SELECT COUNT(*) FROM tabs WHERE owner_id = ?`, ownerID).
		Scan(&overview.Counts.Tabs); err != nil {
		return overview, err
	}
	if err := s.db.QueryRowContext(ctx,
		`SELECT COUNT(*) FROM devices WHERE owner_id = ? AND revoked_at IS NULL`, ownerID).
		Scan(&overview.Counts.Devices); err != nil {
		return overview, err
	}

	bookmarks, err := s.ListBookmarks(ctx, ownerID, "", "")
	if err != nil {
		return overview, err
	}
	if len(bookmarks) > 6 {
		bookmarks = bookmarks[:6]
	}
	overview.RecentBookmarks = bookmarks

	history, err := s.ListHistory(ctx, ownerID, 6)
	if err != nil {
		return overview, err
	}
	overview.RecentHistory = history

	devices, err := s.ListDevices(ctx, ownerID)
	if err != nil {
		return overview, err
	}
	overview.Devices = devices

	var lastSync sql.NullString
	if err := s.db.QueryRowContext(ctx,
		`SELECT MAX(updated_at) FROM bookmarks WHERE owner_id = ? AND deleted_at IS NULL`, ownerID).
		Scan(&lastSync); err != nil {
		return overview, err
	}
	if lastSync.Valid {
		overview.LastSyncAt = &lastSync.String
	}
	return overview, nil
}

func (s *Store) ListHistory(ctx context.Context, ownerID string, limit int) ([]model.HistoryEvent, error) {
	if limit <= 0 || limit > 500 {
		limit = 100
	}
	rows, err := s.db.QueryContext(ctx, `
		SELECT h.id, h.url, h.title, h.visited_at, h.device_id, d.name
		FROM history_events h JOIN devices d ON d.id = h.device_id
		WHERE h.owner_id = ?
		ORDER BY h.visited_at DESC
		LIMIT ?`, ownerID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	events := make([]model.HistoryEvent, 0)
	for rows.Next() {
		var event model.HistoryEvent
		if err := rows.Scan(&event.ID, &event.URL, &event.Title, &event.VisitedAt,
			&event.DeviceID, &event.DeviceName); err != nil {
			return nil, err
		}
		events = append(events, event)
	}
	return events, rows.Err()
}

func (s *Store) GetHistoryEvent(ctx context.Context, ownerID, id string) (model.HistoryEvent, error) {
	var event model.HistoryEvent
	err := s.db.QueryRowContext(ctx, `
		SELECT h.id, h.url, h.title, h.visited_at, h.device_id, d.name
		FROM history_events h JOIN devices d ON d.id = h.device_id
		WHERE h.id = ? AND h.owner_id = ?`, id, ownerID).
		Scan(&event.ID, &event.URL, &event.Title, &event.VisitedAt, &event.DeviceID, &event.DeviceName)
	if errors.Is(err, sql.ErrNoRows) {
		return model.HistoryEvent{}, ErrNotFound
	}
	return event, err
}

func (s *Store) ListTabs(ctx context.Context, ownerID string) ([]model.ActiveTab, error) {
	rows, err := s.db.QueryContext(ctx, `
		SELECT t.id, t.url, t.title, t.device_id, d.name, t.last_seen_at, t.active
		FROM tabs t JOIN devices d ON d.id = t.device_id
		WHERE t.owner_id = ?
		ORDER BY t.last_seen_at DESC`, ownerID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	tabs := make([]model.ActiveTab, 0)
	for rows.Next() {
		var tab model.ActiveTab
		var active int
		if err := rows.Scan(&tab.ID, &tab.URL, &tab.Title, &tab.DeviceID,
			&tab.DeviceName, &tab.LastSeenAt, &active); err != nil {
			return nil, err
		}
		tab.Active = active == 1
		tabs = append(tabs, tab)
	}
	return tabs, rows.Err()
}

func (s *Store) GetTab(ctx context.Context, ownerID, id string) (model.ActiveTab, error) {
	var tab model.ActiveTab
	var active int
	err := s.db.QueryRowContext(ctx, `
		SELECT t.id, t.url, t.title, t.device_id, d.name, t.last_seen_at, t.active
		FROM tabs t JOIN devices d ON d.id = t.device_id
		WHERE t.id = ? AND t.owner_id = ?`, id, ownerID).
		Scan(&tab.ID, &tab.URL, &tab.Title, &tab.DeviceID, &tab.DeviceName, &tab.LastSeenAt, &active)
	if errors.Is(err, sql.ErrNoRows) {
		return model.ActiveTab{}, ErrNotFound
	}
	tab.Active = active == 1
	return tab, err
}

func (s *Store) ListDevices(ctx context.Context, ownerID string) ([]model.Device, error) {
	rows, err := s.db.QueryContext(ctx, `
		SELECT id, name, browser, platform, last_seen_at
		FROM devices
		WHERE owner_id = ? AND revoked_at IS NULL
		ORDER BY last_seen_at DESC NULLS LAST, created_at`, ownerID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	devices := make([]model.Device, 0)
	for rows.Next() {
		var device model.Device
		var lastSeen sql.NullString
		if err := rows.Scan(&device.ID, &device.Name, &device.Browser, &device.Platform, &lastSeen); err != nil {
			return nil, err
		}
		if lastSeen.Valid {
			device.LastSeenAt = &lastSeen.String
		}
		device.Online = online(lastSeen)
		device.Capabilities = capabilities()
		devices = append(devices, device)
	}
	return devices, rows.Err()
}

func (s *Store) CreatePairingCode(ctx context.Context, ownerID string) (string, string, error) {
	expires := time.Now().UTC().Add(10 * time.Minute)
	for attempt := 0; attempt < 12; attempt++ {
		code, err := randomDigits(6)
		if err != nil {
			return "", "", err
		}
		_, err = s.db.ExecContext(ctx,
			`INSERT INTO pairing_codes (code, owner_id, expires_at, created_at) VALUES (?, ?, ?, ?)`,
			code, ownerID, expires.Format(time.RFC3339), model.Now())
		if err == nil {
			return code, expires.Format(time.RFC3339), nil
		}
		if !strings.Contains(err.Error(), "UNIQUE constraint failed") {
			return "", "", err
		}
	}
	return "", "", ErrConflict
}

func (s *Store) PairDevice(ctx context.Context, code, name, browserName, platform string) (model.PairResult, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return model.PairResult{}, err
	}
	defer tx.Rollback()

	var ownerID, expires string
	err = tx.QueryRowContext(ctx,
		`SELECT owner_id, expires_at FROM pairing_codes WHERE code = ? AND used_at IS NULL`, code).
		Scan(&ownerID, &expires)
	if errors.Is(err, sql.ErrNoRows) {
		return model.PairResult{}, ErrNotFound
	}
	if err != nil {
		return model.PairResult{}, err
	}
	expiresAt, parseErr := time.Parse(time.RFC3339, expires)
	if parseErr != nil || time.Now().After(expiresAt) {
		return model.PairResult{}, ErrExpired
	}

	now := model.Now()
	if _, err := tx.ExecContext(ctx, `UPDATE pairing_codes SET used_at = ? WHERE code = ?`, now, code); err != nil {
		return model.PairResult{}, err
	}

	apiKey, err := randomToken("st_")
	if err != nil {
		return model.PairResult{}, err
	}
	deviceID := newID()
	if name == "" {
		name = "Browser"
	}
	_, err = tx.ExecContext(ctx, `
		INSERT INTO devices (id, owner_id, name, browser, platform, api_key_hash, api_key_prefix, last_seen_at, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		deviceID, ownerID, name, browserName, platform, hashToken(apiKey), prefix(apiKey), now, now)
	if err != nil {
		return model.PairResult{}, err
	}
	if err := tx.Commit(); err != nil {
		return model.PairResult{}, err
	}

	device := model.Device{
		ID:           deviceID,
		Name:         name,
		Browser:      browserName,
		Platform:     platform,
		LastSeenAt:   &now,
		Online:       true,
		Capabilities: capabilities(),
	}
	return model.PairResult{Device: device, APIKey: apiKey}, nil
}

func (s *Store) RevokeDevice(ctx context.Context, ownerID, id string) error {
	result, err := s.db.ExecContext(ctx,
		`UPDATE devices SET revoked_at = ? WHERE id = ? AND owner_id = ? AND revoked_at IS NULL`,
		model.Now(), id, ownerID)
	if err != nil {
		return err
	}
	affected, _ := result.RowsAffected()
	if affected == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *Store) Seed(ctx context.Context) error {
	var count int
	if err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM owners`).Scan(&count); err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()

	ownerID := newID()
	now := time.Now().UTC()
	if _, err := tx.ExecContext(ctx,
		`INSERT INTO owners (id, name, created_at) VALUES (?, ?, ?)`,
		ownerID, "Owner", now.Format(time.RFC3339)); err != nil {
		return err
	}

	folders := []struct {
		name string
		kind string
	}{
		{"Bookmarks bar", "bar"},
		{"Other bookmarks", "other"},
		{"Inbox", "inbox"},
		{"Mobile bookmarks", "mobile"},
	}
	folderIDs := map[string]string{}
	for i, folder := range folders {
		id := newID()
		folderIDs[folder.kind] = id
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO folders (id, owner_id, name, system_kind, position)
			VALUES (?, ?, ?, ?, ?)`, id, ownerID, folder.name, folder.kind, i); err != nil {
			return err
		}
	}

	devices := []struct {
		name, browser, platform string
		lastSeen                time.Time
	}{
		{"Chrome on macOS", "Chrome", "macOS", now.Add(-2 * time.Minute)},
		{"Firefox on Linux", "Firefox", "Linux", now.Add(-2 * time.Hour)},
	}
	deviceIDs := make([]string, 0, len(devices))
	for _, device := range devices {
		id := newID()
		deviceIDs = append(deviceIDs, id)
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO devices (id, owner_id, name, browser, platform, last_seen_at, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?)`,
			id, ownerID, device.name, device.browser, device.platform,
			device.lastSeen.Format(time.RFC3339), device.lastSeen.Format(time.RFC3339)); err != nil {
			return err
		}
	}

	seedBookmarks := []struct {
		folder, title, url string
		tags               []model.Tag
		age                time.Duration
	}{
		{"bar", "Go by Example", "https://gobyexample.com/",
			[]model.Tag{{Name: "go", Source: "manual"}, {Name: "reference", Source: "ai"}}, 2 * time.Hour},
		{"bar", "MDN: Web Share Target API", "https://developer.mozilla.org/en-US/docs/Web/Manifest/share_target",
			[]model.Tag{{Name: "web", Source: "manual"}, {Name: "docs", Source: "ai"}}, 5 * time.Hour},
		{"bar", "WXT: Web Extension Framework", "https://wxt.dev/",
			[]model.Tag{{Name: "extension", Source: "manual"}}, 8 * time.Hour},
		{"other", "SQLite Write-Ahead Logging", "https://sqlite.org/wal.html",
			[]model.Tag{{Name: "sqlite", Source: "manual"}}, 24 * time.Hour},
		{"other", "Geist Design System", "https://vercel.com/geist/introduction",
			[]model.Tag{{Name: "design", Source: "manual"}, {Name: "geist", Source: "manual"}}, 30 * time.Hour},
		{"inbox", "Kiroween 2026", "https://kiroween.devpost.com/",
			[]model.Tag{{Name: "event", Source: "manual"}}, 36 * time.Hour},
		{"inbox", "Vite Guide", "https://vite.dev/guide/",
			nil, 48 * time.Hour},
		{"other", "React Router", "https://reactrouter.com/",
			[]model.Tag{{Name: "react", Source: "manual"}}, 60 * time.Hour},
	}
	for i, bookmark := range seedBookmarks {
		id := newID()
		created := now.Add(-bookmark.age).Format(time.RFC3339)
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO bookmarks
				(id, owner_id, folder_id, title, url, normalized_url, position, version, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
			id, ownerID, folderIDs[bookmark.folder], bookmark.title, bookmark.url,
			model.NormalizeURL(bookmark.url), i, created, created); err != nil {
			return err
		}
		for _, tag := range bookmark.tags {
			if _, err := tx.ExecContext(ctx,
				`INSERT INTO bookmark_tags (bookmark_id, owner_id, name, source) VALUES (?, ?, ?, ?)`,
				id, ownerID, tag.Name, tag.Source); err != nil {
				return err
			}
		}
	}

	seedHistory := []struct {
		title, url string
		device     int
		age        time.Duration
	}{
		{"Go by Example: Slices", "https://gobyexample.com/slices", 0, time.Hour},
		{"MDN: Web Share Target API", "https://developer.mozilla.org/en-US/docs/Web/Manifest/share_target", 0, 2 * time.Hour},
		{"WXT Content Scripts", "https://wxt.dev/guide/essentials/content-scripts.html", 0, 3 * time.Hour},
		{"SQLite: WAL", "https://sqlite.org/wal.html", 1, 5 * time.Hour},
		{"Geist Colors", "https://vercel.com/geist/colors", 0, 26 * time.Hour},
		{"Kiroween rules", "https://kiroween.devpost.com/rules", 1, 28 * time.Hour},
		{"Vite Guide", "https://vite.dev/guide/", 1, 50 * time.Hour},
		{"React Router Tutorial", "https://reactrouter.com/start/declarative/installation", 0, 54 * time.Hour},
	}
	for _, event := range seedHistory {
		visited := now.Add(-event.age).Format(time.RFC3339)
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO history_events (id, owner_id, device_id, url, normalized_url, title, visited_at, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
			newID(), ownerID, deviceIDs[event.device], event.url, model.NormalizeURL(event.url),
			event.title, visited, visited); err != nil {
			return err
		}
	}

	seedTabs := []struct {
		title, url string
		device     int
		age        time.Duration
	}{
		{"Go by Example", "https://gobyexample.com/", 0, time.Minute},
		{"WXT: Web Extension Framework", "https://wxt.dev/", 0, 2 * time.Minute},
		{"Geist Design System", "https://vercel.com/geist/introduction", 0, 4 * time.Minute},
		{"SQLite Write-Ahead Logging", "https://sqlite.org/wal.html", 1, 7 * time.Minute},
	}
	for _, tab := range seedTabs {
		seen := now.Add(-tab.age).Format(time.RFC3339)
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO tabs (id, owner_id, device_id, url, title, last_seen_at, active, created_at)
			VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
			newID(), ownerID, deviceIDs[tab.device], tab.url, tab.title, seen, seen); err != nil {
			return err
		}
	}

	return tx.Commit()
}

func (s *Store) SyncSnapshot(ctx context.Context, ownerID string) (model.SyncSnapshot, error) {
	bookmarks, err := s.ListBookmarks(ctx, ownerID, "", "")
	if err != nil {
		return model.SyncSnapshot{}, err
	}
	folders, err := s.Folders(ctx, ownerID)
	if err != nil {
		return model.SyncSnapshot{}, err
	}
	var cursor int64
	if err := s.db.QueryRowContext(ctx,
		`SELECT COALESCE(MAX(cursor), 0) FROM sync_changes WHERE owner_id = ?`, ownerID).Scan(&cursor); err != nil {
		return model.SyncSnapshot{}, err
	}
	return model.SyncSnapshot{
		Bookmarks:  bookmarks,
		Folders:    folders,
		Cursor:     cursor,
		ServerTime: model.Now(),
	}, nil
}

func (s *Store) AddHistoryEvents(ctx context.Context, ownerID, deviceID string, events []model.HistoryInput) (int, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()

	statement, err := tx.PrepareContext(ctx, `
		INSERT OR IGNORE INTO history_events
			(id, owner_id, device_id, url, normalized_url, title, visited_at, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
	if err != nil {
		return 0, err
	}
	defer statement.Close()

	inserted := 0
	for _, event := range events {
		visited := event.VisitedAt.UTC().Format(time.RFC3339)
		title := strings.TrimSpace(event.Title)
		if title == "" {
			title = model.TitleFromURL(event.URL)
		}
		result, err := statement.ExecContext(ctx,
			newID(), ownerID, deviceID, event.URL, model.NormalizeURL(event.URL),
			title, visited, model.Now())
		if err != nil {
			return 0, err
		}
		affected, _ := result.RowsAffected()
		inserted += int(affected)
	}
	if err := tx.Commit(); err != nil {
		return 0, err
	}
	return inserted, nil
}

func (s *Store) ReplaceTabs(ctx context.Context, ownerID, deviceID string, tabs []model.TabInput, complete bool) (int, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()

	if complete {
		if _, err := tx.ExecContext(ctx,
			`DELETE FROM tabs WHERE owner_id = ? AND device_id = ?`, ownerID, deviceID); err != nil {
			return 0, err
		}
	}

	now := model.Now()
	statement, err := tx.PrepareContext(ctx, `
		INSERT INTO tabs (id, owner_id, device_id, url, title, last_seen_at, active, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT(device_id, url) DO UPDATE SET
			title = excluded.title,
			last_seen_at = excluded.last_seen_at,
			active = excluded.active`)
	if err != nil {
		return 0, err
	}
	defer statement.Close()

	for _, tab := range tabs {
		title := strings.TrimSpace(tab.Title)
		if title == "" {
			title = model.TitleFromURL(tab.URL)
		}
		active := 0
		if tab.Active {
			active = 1
		}
		if _, err := statement.ExecContext(ctx,
			newID(), ownerID, deviceID, tab.URL, title, now, active, now); err != nil {
			return 0, err
		}
	}
	if err := tx.Commit(); err != nil {
		return 0, err
	}
	return len(tabs), nil
}

type rowScanner interface {
	Scan(dest ...any) error
}

func scanBookmark(row rowScanner) (model.Bookmark, error) {
	var bookmark model.Bookmark
	err := row.Scan(&bookmark.ID, &bookmark.Title, &bookmark.URL, &bookmark.FolderID,
		&bookmark.FolderName, &bookmark.CreatedAt, &bookmark.UpdatedAt, &bookmark.Version)
	if err != nil {
		return model.Bookmark{}, err
	}
	bookmark.Tags = []model.Tag{}
	return bookmark, nil
}

func online(lastSeen sql.NullString) bool {
	if !lastSeen.Valid {
		return false
	}
	seen, err := time.Parse(time.RFC3339, lastSeen.String)
	if err != nil {
		return false
	}
	return time.Since(seen) < 5*time.Minute
}

func capabilities() []string {
	return []string{"bookmarks", "history", "tabs"}
}

func newID() string {
	id, err := uuid.NewV7()
	if err != nil {
		return uuid.NewString()
	}
	return id.String()
}

func randomToken(prefix string) (string, error) {
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return prefix + base64.RawURLEncoding.EncodeToString(buf), nil
}

func randomDigits(length int) (string, error) {
	var builder strings.Builder
	for i := 0; i < length; i++ {
		value, err := rand.Int(rand.Reader, big.NewInt(10))
		if err != nil {
			return "", err
		}
		builder.WriteString(strconv.FormatInt(value.Int64(), 10))
	}
	return builder.String(), nil
}

func hashToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func prefix(token string) string {
	if len(token) <= 10 {
		return token
	}
	return token[:10]
}
