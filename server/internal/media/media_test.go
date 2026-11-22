package media

import (
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

const id = "01a2031e-7f86-77a9-8ffe-e55f2ab79d37"

func TestSaveOpenRemove(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "nested", "media")
	store, err := New(dir)
	if err != nil {
		t.Fatal(err)
	}
	if err := store.Save(id, Cover, []byte("first")); err != nil {
		t.Fatal(err)
	}
	if err := store.Save(id, Cover, []byte("second")); err != nil {
		t.Fatal(err)
	}
	if err := store.Save(id, Favicon, []byte("icon")); err != nil {
		t.Fatal(err)
	}

	file, info, err := store.Open(id, Cover)
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	body, _ := io.ReadAll(file)
	if string(body) != "second" || info.Size() != 6 {
		t.Fatalf("body = %q size = %d", body, info.Size())
	}

	entries, _ := os.ReadDir(dir)
	for _, entry := range entries {
		if strings.HasPrefix(entry.Name(), ".upload-") {
			t.Fatalf("temp file left behind: %s", entry.Name())
		}
	}

	store.Remove(id)
	if _, _, err := store.Open(id, Cover); !os.IsNotExist(err) {
		t.Fatalf("cover after remove: %v", err)
	}
	if _, _, err := store.Open(id, Favicon); !os.IsNotExist(err) {
		t.Fatalf("favicon after remove: %v", err)
	}
	store.Remove(id) // idempotent
}

func TestRejectsKeysThatCouldEscapeTheDirectory(t *testing.T) {
	store, err := New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	for _, bad := range []string{"", "../../etc/passwd", "a/b", `..\..\x`, "short", strings.Repeat("a", 65), "id with space"} {
		if err := store.Save(bad, Cover, []byte("x")); err == nil {
			t.Errorf("Save accepted id %q", bad)
		}
		if _, _, err := store.Open(bad, Cover); err == nil {
			t.Errorf("Open accepted id %q", bad)
		}
	}
	if err := store.Save(id, Kind("../x"), []byte("x")); err == nil {
		t.Error("Save accepted a bad kind")
	}
}

func TestNewRequiresDirectory(t *testing.T) {
	if _, err := New(""); err == nil {
		t.Fatal("empty directory accepted")
	}
}
