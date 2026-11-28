package store

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"
)

var retentionNow = time.Date(2026, 11, 28, 12, 0, 0, 0, time.UTC)

// visits adds one visit per age (in days) for the owner, straight into the table.
func visits(t *testing.T, st *Store, owner string, ages ...float64) {
	t.Helper()
	var device string
	if err := st.db.QueryRowContext(context.Background(), `SELECT id FROM devices WHERE owner_id = ? LIMIT 1`, owner).Scan(&device); err != nil {
		t.Fatalf("the demo vault has no paired browser to attach visits to: %v", err)
	}
	for i, age := range ages {
		at := retentionNow.Add(-time.Duration(age * 24 * float64(time.Hour))).Format(time.RFC3339)
		u := fmt.Sprintf("https://retention.example/%d-%v", i, age)
		if _, err := st.db.ExecContext(context.Background(), `
			INSERT INTO history_events (id, owner_id, device_id, url, normalized_url, title, visited_at, created_at)
			VALUES (?, ?, ?, ?, ?, 't', ?, ?)`, newID(), owner, device, u, u, at, at); err != nil {
			t.Fatal(err)
		}
	}
}

func remaining(t *testing.T, st *Store, owner string) int {
	return count(t, st, `SELECT COUNT(*) FROM history_events WHERE owner_id = ? AND url LIKE 'https://retention.example/%'`, owner)
}

func TestHistoryRetentionDefaultsToTheServerSetting(t *testing.T) {
	ctx := context.Background()
	st, owner := importStore(t)
	for fallback, want := range map[int]int{30: 30, 7: 7, 0: 30, -1: 30, 400: 30} {
		if got, err := st.HistoryRetentionDays(ctx, owner, fallback); err != nil || got != want {
			t.Errorf("fallback %d: got %d, %v; want %d", fallback, got, err, want)
		}
	}
}

func TestShorteningRetentionAsksFirstThenDeletes(t *testing.T) {
	ctx := context.Background()
	st, owner := importStore(t)
	visits(t, st, owner, 0.5, 2, 6, 10, 40, 100)
	before := count(t, st, `SELECT COUNT(*) FROM history_events WHERE owner_id = ?`, owner)

	// 7 days would delete the visits that are 10, 40 and 100 days old: ask, change nothing.
	deleted, err := st.SetHistoryRetention(ctx, owner, 7, false, retentionNow)
	var confirm *ConfirmError
	if !errors.As(err, &confirm) || deleted != 0 {
		t.Fatalf("without confirm: deleted %d, err %v; want a ConfirmError", deleted, err)
	}
	if confirm.Days != 7 || confirm.WouldDelete < 3 || confirm.Total != before {
		t.Errorf("confirm = %+v (before %d)", confirm, before)
	}
	if got, _ := st.HistoryRetentionDays(ctx, owner, 30); got != 30 {
		t.Errorf("asking changed the setting to %d", got)
	}
	if remaining(t, st, owner) != 6 {
		t.Fatal("asking deleted visits")
	}

	// Confirmed: the setting changes and the older visits go; newer ones stay.
	if _, err := st.SetHistoryRetention(ctx, owner, 7, true, retentionNow); err != nil {
		t.Fatal(err)
	}
	if got, _ := st.HistoryRetentionDays(ctx, owner, 30); got != 7 {
		t.Errorf("setting = %d, want 7", got)
	}
	if remaining(t, st, owner) != 3 {
		t.Errorf("visits left = %d, want 3 (0.5, 2 and 6 days old)", remaining(t, st, owner))
	}

	// Lengthening deletes nothing and needs no confirmation.
	if deleted, err := st.SetHistoryRetention(ctx, owner, 90, false, retentionNow); err != nil || deleted != 0 {
		t.Errorf("lengthening: deleted %d, err %v", deleted, err)
	}
	// One day is allowed; the one visit older than it (2 and 6 days) goes once confirmed.
	if _, err := st.SetHistoryRetention(ctx, owner, 1, true, retentionNow); err != nil {
		t.Fatal(err)
	}
	if remaining(t, st, owner) != 1 {
		t.Errorf("visits left = %d, want 1", remaining(t, st, owner))
	}
}

func TestRetentionRefusesDaysOutOfRange(t *testing.T) {
	st, owner := importStore(t)
	for _, days := range []int{0, -1, 366, 10000} {
		_, err := st.SetHistoryRetention(context.Background(), owner, days, true, retentionNow)
		var ruleErr *RuleError
		if !errors.As(err, &ruleErr) {
			t.Errorf("%d days: err = %v, want a RuleError", days, err)
		}
	}
}

func TestPurgeHistoryUsesTheOwnersChoiceAndIsRepeatable(t *testing.T) {
	ctx := context.Background()
	st, owner := importStore(t)
	visits(t, st, owner, 0.5, 3, 20, 45)
	// Nothing chosen: the server's 30 days apply.
	n, err := st.PurgeHistory(ctx, retentionNow, 30)
	if err != nil || remaining(t, st, owner) != 3 {
		t.Fatalf("purge at 30: deleted %d, err %v, left %d, want 3", n, err, remaining(t, st, owner))
	}
	// A choice of 7 days wins over the server's setting.
	if _, err := st.db.ExecContext(ctx, `UPDATE owners SET history_retention_days = 7 WHERE id = ?`, owner); err != nil {
		t.Fatal(err)
	}
	if _, err := st.PurgeHistory(ctx, retentionNow, 30); err != nil || remaining(t, st, owner) != 2 {
		t.Fatalf("purge at 7: err %v, left %d, want 2", err, remaining(t, st, owner))
	}
	// Again: nothing more to do.
	if n, err := st.PurgeHistory(ctx, retentionNow, 30); err != nil || n != 0 {
		t.Errorf("second purge deleted %d, err %v", n, err)
	}
}
