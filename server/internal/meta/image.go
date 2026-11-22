package meta

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
)

// Image is a downloaded, content-verified image.
type Image struct {
	Data []byte
	MIME string
}

// ErrNotImage means the response was not an image we are willing to store.
var ErrNotImage = errors.New("response is not a supported image")

// ErrTooLarge means the image exceeded the size limit.
var ErrTooLarge = errors.New("image is too large")

// Types Go's sniffer can positively identify from bytes. SVG and AVIF are
// handled separately because the sniffer does not know them.
var allowedImageTypes = map[string]bool{
	"image/jpeg":   true,
	"image/png":    true,
	"image/gif":    true,
	"image/webp":   true,
	"image/x-icon": true,
	"image/bmp":    true,
}

// FetchImage downloads an image and verifies its type from the bytes, not from
// the server's say-so. Anything else is rejected, so a hostile page cannot get
// HTML or script stored under an image name.
func FetchImage(ctx context.Context, rawURL string, maxBytes int64) (Image, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return Image{}, err
	}
	req.Header.Set("User-Agent", botUserAgent)
	req.Header.Set("Accept", "image/avif,image/webp,image/png,image/jpeg,image/svg+xml,image/*;q=0.8")

	resp, err := defaultClient.Do(req)
	if err != nil {
		return Image{}, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return Image{}, fmt.Errorf("unexpected status %d", resp.StatusCode)
	}
	if resp.ContentLength > maxBytes {
		return Image{}, ErrTooLarge
	}

	data, err := io.ReadAll(io.LimitReader(resp.Body, maxBytes+1))
	if err != nil {
		return Image{}, err
	}
	if int64(len(data)) > maxBytes {
		return Image{}, ErrTooLarge
	}
	if len(data) == 0 {
		return Image{}, ErrNotImage
	}

	mime := sniffImage(data, resp.Header.Get("Content-Type"))
	if mime == "" {
		return Image{}, ErrNotImage
	}
	return Image{Data: data, MIME: mime}, nil
}

// sniffImage returns the verified MIME type, or "" if the bytes are not an
// allowed image. SVG is the one type Go cannot sniff, so it needs both an SVG
// declaration and SVG-looking content.
func sniffImage(data []byte, declared string) string {
	sniffed := http.DetectContentType(data)
	if i := strings.Index(sniffed, ";"); i >= 0 {
		sniffed = sniffed[:i]
	}
	if sniffed == "image/vnd.microsoft.icon" {
		sniffed = "image/x-icon"
	}
	if allowedImageTypes[sniffed] {
		return sniffed
	}

	if strings.Contains(strings.ToLower(declared), "image/svg+xml") && looksLikeSVG(data) {
		return "image/svg+xml"
	}
	if isAVIF(data) {
		return "image/avif"
	}
	return ""
}

func looksLikeSVG(data []byte) bool {
	head := data
	if len(head) > 2048 {
		head = head[:2048]
	}
	lower := bytes.ToLower(head)
	trimmed := bytes.TrimLeft(lower, "\xef\xbb\xbf \t\r\n")
	if bytes.HasPrefix(trimmed, []byte("<html")) || bytes.HasPrefix(trimmed, []byte("<!doctype html")) {
		return false
	}
	return bytes.Contains(lower, []byte("<svg"))
}

// isAVIF checks the ISO-BMFF "ftyp" box for an avif brand. Go's sniffer does
// not know AVIF.
func isAVIF(data []byte) bool {
	if len(data) < 12 || string(data[4:8]) != "ftyp" {
		return false
	}
	brand := string(data[8:12])
	return brand == "avif" || brand == "avis"
}
