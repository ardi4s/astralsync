package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"
)

// History a vault keeps: the owner picks a number of days (R6.6) and older visits are deleted, at
// once when the choice is shortened and on every maintenance run after that.
const (
	MinHistoryRetentionDays = 1
	MaxHistoryRetentionDays = 365
	defaultRetentionDays    = 30
)

// ConfirmError says a change would delete visits and asks the caller to confirm it first.
type ConfirmError struct {
	Days        int
	WouldDelete int
	Total       int
}

func (e *ConfirmError) Error() string {
	return fmt.Sprintf("Visits older than %d %s will be deleted: %d of %d.", e.Days, plural(e.Days, "day", "days"), e.WouldDelete, e.Total)
}

func plural(n int, one, many string) string {
	if n == 1 {
		return one
	}
	return many
}

func retentionCutoff(now time.Time, days int) string {
	return now.UTC().Add(-time.Duration(days) * 24 * time.Hour).Format(time.RFC3339)
}

// HistoryRetentionDays is how many days of history the owner keeps. fallback is the server's own
// setting (ASTRALSYNC_HISTORY_RETENTION_DAYS), used until the owner chooses.
func (s *Store) HistoryRetentionDays(ctx context.Context, ownerID string, fallback int) (int, error) {
	if fallback < MinHistoryRetentionDays || fallback > MaxHistoryRetentionDays {
		fallback = defaultRetentionDays
	}
	var days int
	err := s.db.QueryRowContext(ctx, `SELECT history_retention_days FROM owners WHERE id = ?`, ownerID).Scan(&days)
	if errors.Is(err, sql.ErrNoRows) || (err == nil && days == 0) {
		return fallback, nil
	}
	if err != nil {
		return 0, err
	}
	return days, nil
}

// SetHistoryRetention changes how many days of history are kept and deletes what is older. A
// change that would delete visits needs confirm; without it nothing changes and a *ConfirmError
// says how many visits are at stake. It returns how many visits it deleted.
func (s *Store) SetHistoryRetention(ctx context.Context, ownerID string, days int, confirm bool, now time.Time) (int, error) {
	if days < MinHistoryRetentionDays || days > MaxHistoryRetentionDays {
		return 0, rule(RuleInvalid, "history can be kept for %d to %d days", MinHistoryRetentionDays, MaxHistoryRetentionDays)
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, err
	}
	defer func() { _ = tx.Rollback() }()

	cutoff := retentionCutoff(now, days)
	var old, total int
	if err := tx.QueryRowContext(ctx, `
		SELECT COALESCE(SUM(visited_at < ?), 0), COUNT(*) FROM history_events WHERE owner_id = ?`,
		cutoff, ownerID).Scan(&old, &total); err != nil {
		return 0, err
	}
	if old > 0 && !confirm {
		return 0, &ConfirmError{Days: days, WouldDelete: old, Total: total}
	}
	if _, err := tx.ExecContext(ctx, `UPDATE owners SET history_retention_days = ? WHERE id = ?`, days, ownerID); err != nil {
		return 0, err
	}
	deleted := 0
	if old > 0 {
		res, err := tx.ExecContext(ctx, `DELETE FROM history_events WHERE owner_id = ? AND visited_at < ?`, ownerID, cutoff)
		if err != nil {
			return 0, err
		}
		n, _ := res.RowsAffected()
		deleted = int(n)
	}
	if err := tx.Commit(); err != nil {
		return 0, err
	}
	return deleted, nil
}

// PurgeHistory deletes, for every owner, the visits older than that owner's retention. Running it
// again is harmless.
func (s *Store) PurgeHistory(ctx context.Context, now time.Time, fallback int) (int64, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT id FROM owners`)
	if err != nil {
		return 0, err
	}
	var owners []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			return 0, err
		}
		owners = append(owners, id)
	}
	if err := rows.Close(); err != nil {
		return 0, err
	}
	var total int64
	for _, owner := range owners {
		days, err := s.HistoryRetentionDays(ctx, owner, fallback)
		if err != nil {
			return total, err
		}
		res, err := s.db.ExecContext(ctx, `DELETE FROM history_events WHERE owner_id = ? AND visited_at < ?`, owner, retentionCutoff(now, days))
		if err != nil {
			return total, err
		}
		n, _ := res.RowsAffected()
		total += n
	}
	return total, nil
}
