// Package media keeps downloaded cover images and favicons on disk, so the
// browser never has to contact a bookmarked site to render the library.
package media

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
)

type Kind string

const (
	Cover   Kind = "cover"
	Favicon Kind = "favicon"
)

// Valid reports whether k is a kind this package stores.
func (k Kind) Valid() bool { return k == Cover || k == Favicon }

var idPattern = regexp.MustCompile(`^[0-9A-Za-z-]{8,64}$`)

// ErrInvalid means the id or kind could not safely become a file name.
var ErrInvalid = errors.New("invalid media key")

// Store writes files named <id>.<kind> inside one directory. File names never
// contain anything from the network; the extension-less name plus a MIME type
// kept in the database is enough to serve them.
type Store struct {
	dir string
}

func New(dir string) (*Store, error) {
	if dir == "" {
		return nil, errors.New("media directory is empty")
	}
	if err := os.MkdirAll(dir, 0o750); err != nil {
		return nil, fmt.Errorf("create media directory: %w", err)
	}
	return &Store{dir: dir}, nil
}

func (s *Store) path(id string, kind Kind) (string, error) {
	if !idPattern.MatchString(id) || !kind.Valid() {
		return "", ErrInvalid
	}
	return filepath.Join(s.dir, id+"."+string(kind)), nil
}

// Save replaces the file atomically, so a reader never sees a half-written
// image.
func (s *Store) Save(id string, kind Kind, data []byte) error {
	target, err := s.path(id, kind)
	if err != nil {
		return err
	}
	tmp, err := os.CreateTemp(s.dir, ".upload-*")
	if err != nil {
		return err
	}
	tmpName := tmp.Name()
	if _, err := tmp.Write(data); err != nil {
		tmp.Close()
		os.Remove(tmpName)
		return err
	}
	if err := tmp.Close(); err != nil {
		os.Remove(tmpName)
		return err
	}
	if err := os.Chmod(tmpName, 0o640); err != nil {
		os.Remove(tmpName)
		return err
	}
	if err := os.Rename(tmpName, target); err != nil {
		os.Remove(tmpName)
		return err
	}
	return nil
}

// Open returns the stored file. The caller closes it.
func (s *Store) Open(id string, kind Kind) (*os.File, os.FileInfo, error) {
	target, err := s.path(id, kind)
	if err != nil {
		return nil, nil, err
	}
	file, err := os.Open(target)
	if err != nil {
		return nil, nil, err
	}
	info, err := file.Stat()
	if err != nil {
		file.Close()
		return nil, nil, err
	}
	return file, info, nil
}

// Remove deletes every stored file for the bookmark. Missing files are fine.
func (s *Store) Remove(id string) {
	for _, kind := range []Kind{Cover, Favicon} {
		if target, err := s.path(id, kind); err == nil {
			_ = os.Remove(target)
		}
	}
}
