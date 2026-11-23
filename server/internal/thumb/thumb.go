// Package thumb turns a downloaded image into the cover AstralSync stores,
// following Shiori's approach: a large landscape image is kept (re-encoded and
// capped in size); anything smaller, square or portrait becomes a fixed-size
// card with the image centred over a blurred, brightened copy of itself.
//
// The card matches Shiori's (go-shiori/shiori internal/core/processing.go) at
// twice the size: background flattened on white, filled to the card, Gaussian
// blur sigma 150 at 600x400 (300 here) so no shape of the icon survives, +30%
// brightness, and the image on top never enlarged past Shiori's scale.
//
// Re-encoding also drops EXIF and anything else hidden in the original file.
// Formats the standard library cannot decode (SVG, AVIF, ICO) are returned
// unchanged, except when the image is an icon standing in for a cover: then a
// card is required and undecodable input is rejected.
package thumb

import (
	"bytes"
	"errors"
	"image"
	"image/color"
	"image/jpeg"

	// Decoders registered with image.Decode.
	_ "image/gif"
	_ "image/png"

	"golang.org/x/image/draw"

	_ "golang.org/x/image/bmp"
	_ "golang.org/x/image/webp"
)

const (
	// CardWidth and CardHeight are the size of a generated card (3:2, twice
	// Shiori's 600x400 so it stays sharp on phone screens).
	CardWidth  = 1200
	CardHeight = 800

	// A kept image is scaled down to at most this width.
	MaxWidth = 1600

	// Shiori keeps an image as-is when it is at least 600x400 and wider than 1.3:1.
	minKeepWidth  = 600
	minKeepHeight = 400
	minKeepRatio  = 1.3

	// Shiori fits the image into 600x400 without enlarging it. The card here
	// is twice that size, so the image may grow up to 2x to look the same.
	maxUpscale    = 2.0
	jpegQuality   = 82
	blurDownscale = 24
	// Three box passes of this radius on the 1/24 image are a Gaussian with
	// sigma ~12.5 there, i.e. ~300px on the card: Shiori's sigma 150 at 600px.
	blurRadius = 12
	// Shiori's imaging.AdjustBrightness(bg, 30): add 30% of full scale.
	brighten = 0.30

	// Images with more pixels than this are refused before decoding, so a small
	// file cannot expand into gigabytes of memory.
	maxPixels = 50_000_000
)

// ErrUndecodable means the image is in a format this package cannot read, or
// is corrupt.
var ErrUndecodable = errors.New("image cannot be decoded")

// ErrTooManyPixels means the image is larger than this package will decode.
var ErrTooManyPixels = errors.New("image has too many pixels")

// ErrTooSmall means an icon is too small to stand in for a cover.
var ErrTooSmall = errors.New("icon is too small for a cover")

// minIconEdge is the smallest icon edge used as a card. Shiori has no minimum;
// below 16px an icon is only a few blurry pixels in the middle.
const minIconEdge = 16

var decodable = map[string]bool{
	"image/jpeg": true,
	"image/png":  true,
	"image/gif":  true,
	"image/webp": true,
	"image/bmp":  true,
}

// Cover returns the bytes and MIME type to store for a cover. fromIcon marks a
// site icon used because the page had no cover image; it always becomes a card.
func Cover(data []byte, mime string, fromIcon bool) ([]byte, string, error) {
	src, err := decode(data, mime)
	if errors.Is(err, errUnsupported) {
		if fromIcon {
			return nil, "", ErrUndecodable
		}
		return data, mime, nil
	}
	if err != nil {
		return nil, "", err
	}
	if fromIcon && min(src.Bounds().Dx(), src.Bounds().Dy()) < minIconEdge {
		return nil, "", ErrTooSmall
	}

	var out image.Image
	if !fromIcon && keepAsIs(src.Bounds().Dx(), src.Bounds().Dy()) {
		out = capWidth(flatten(src), MaxWidth)
	} else {
		out = card(src)
	}

	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, out, &jpeg.Options{Quality: jpegQuality}); err != nil {
		return nil, "", err
	}
	return buf.Bytes(), "image/jpeg", nil
}

var errUnsupported = errors.New("format not handled")

// decode reads JPEG, PNG, GIF (first frame), WebP, BMP and ICO. Other types
// return errUnsupported so the caller can keep the original bytes.
func decode(data []byte, mime string) (image.Image, error) {
	if mime == "image/x-icon" {
		img, err := decodeICO(data)
		if err != nil {
			return nil, ErrUndecodable
		}
		return img, nil
	}
	if !decodable[mime] {
		return nil, errUnsupported
	}
	config, _, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || config.Width <= 0 || config.Height <= 0 {
		return nil, ErrUndecodable
	}
	if int64(config.Width)*int64(config.Height) > maxPixels {
		return nil, ErrTooManyPixels
	}
	img, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, ErrUndecodable
	}
	return img, nil
}

func keepAsIs(width, height int) bool {
	return width >= minKeepWidth && height >= minKeepHeight &&
		float64(width)/float64(height) > minKeepRatio
}

// flatten paints the image over white, as Shiori does, because JPEG has no
// transparency.
func flatten(src image.Image) *image.RGBA {
	b := src.Bounds()
	dst := image.NewRGBA(image.Rect(0, 0, b.Dx(), b.Dy()))
	draw.Draw(dst, dst.Bounds(), image.NewUniform(color.White), image.Point{}, draw.Src)
	draw.Draw(dst, dst.Bounds(), src, b.Min, draw.Over)
	return dst
}

func capWidth(src *image.RGBA, maxWidth int) image.Image {
	w, h := src.Bounds().Dx(), src.Bounds().Dy()
	if w <= maxWidth {
		return src
	}
	nh := max(1, h*maxWidth/w)
	dst := image.NewRGBA(image.Rect(0, 0, maxWidth, nh))
	draw.CatmullRom.Scale(dst, dst.Bounds(), src, src.Bounds(), draw.Src, nil)
	return dst
}

// card centres src over a blurred, brightened copy of itself that fills the card.
// Like Shiori, only the background is flattened on white; transparent parts of
// the image on top show the background through.
func card(src image.Image) image.Image {
	dst := image.NewRGBA(image.Rect(0, 0, CardWidth, CardHeight))
	bg := flatten(src)

	// Background: crop to fill, shrink a lot, then stretch back. Two bilinear
	// passes through a tiny image are a cheap, wide blur.
	small := image.NewRGBA(image.Rect(0, 0, CardWidth/blurDownscale, CardHeight/blurDownscale))
	draw.ApproxBiLinear.Scale(small, small.Bounds(), bg, fillRect(bg.Bounds(), CardWidth, CardHeight), draw.Src, nil)
	// Three box passes approximate a Gaussian; without them the stretched
	// tiny image shows its pixels as blocks.
	for i := 0; i < 3; i++ {
		boxBlur(small, blurRadius)
	}
	lighten(small, brighten)
	draw.BiLinear.Scale(dst, dst.Bounds(), small, small.Bounds(), draw.Src, nil)

	// Foreground: fit inside the card (imaging.Fit), never past maxUpscale.
	w, h := src.Bounds().Dx(), src.Bounds().Dy()
	scale := min(float64(CardWidth)/float64(w), float64(CardHeight)/float64(h), maxUpscale)
	fw, fh := max(1, int(float64(w)*scale)), max(1, int(float64(h)*scale))
	x, y := (CardWidth-fw)/2, (CardHeight-fh)/2
	draw.CatmullRom.Scale(dst, image.Rect(x, y, x+fw, y+fh), src, src.Bounds(), draw.Over, nil)
	return dst
}

// fillRect is the centred part of r with the aspect ratio of w:h, like CSS
// object-fit: cover.
func fillRect(r image.Rectangle, w, h int) image.Rectangle {
	rw, rh := r.Dx(), r.Dy()
	if rw*h > rh*w {
		cw := rh * w / h
		x := r.Min.X + (rw-cw)/2
		return image.Rect(x, r.Min.Y, x+cw, r.Max.Y)
	}
	ch := rw * h / w
	y := r.Min.Y + (rh-ch)/2
	return image.Rect(r.Min.X, y, r.Max.X, y+ch)
}

// boxBlur averages each pixel with its neighbours within radius, horizontally
// then vertically. Edges clamp to the border pixel.
func boxBlur(img *image.RGBA, radius int) {
	w, h := img.Bounds().Dx(), img.Bounds().Dy()
	tmp := make([]uint8, len(img.Pix))
	pass := func(src, dst []uint8, horizontal bool) {
		lines, length := h, w
		if !horizontal {
			lines, length = w, h
		}
		for line := 0; line < lines; line++ {
			index := func(i int) int {
				i = min(max(i, 0), length-1)
				if horizontal {
					return line*img.Stride + i*4
				}
				return i*img.Stride + line*4
			}
			for i := 0; i < length; i++ {
				var sum [4]int
				for k := -radius; k <= radius; k++ {
					j := index(i + k)
					for c := 0; c < 4; c++ {
						sum[c] += int(src[j+c])
					}
				}
				o := index(i)
				for c := 0; c < 4; c++ {
					dst[o+c] = uint8(sum[c] / (2*radius + 1))
				}
			}
		}
	}
	pass(img.Pix, tmp, true)
	pass(tmp, img.Pix, false)
}

// lighten adds amount of full scale to every channel, clamped, like
// imaging.AdjustBrightness.
func lighten(img *image.RGBA, amount float64) {
	shift := int(255*amount + 0.5)
	for i := 0; i < len(img.Pix); i += 4 {
		for c := 0; c < 3; c++ {
			img.Pix[i+c] = uint8(min(255, int(img.Pix[i+c])+shift))
		}
	}
}
