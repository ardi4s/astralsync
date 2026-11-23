package thumb

import (
	"bytes"
	"encoding/binary"
	"hash/crc32"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"testing"
)

func pngBytes(t *testing.T, w, h int, fill color.Color) []byte {
	t.Helper()
	img := image.NewNRGBA(image.Rect(0, 0, w, h))
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			img.Set(x, y, fill)
		}
	}
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func decodeJPEG(t *testing.T, data []byte) image.Image {
	t.Helper()
	img, err := jpeg.Decode(bytes.NewReader(data))
	if err != nil {
		t.Fatalf("output is not a JPEG: %v", err)
	}
	return img
}

func TestLargeLandscapeIsKeptAtItsSize(t *testing.T) {
	out, mime, err := Cover(pngBytes(t, 1200, 630, color.NRGBA{200, 30, 30, 255}), "image/png", false)
	if err != nil || mime != "image/jpeg" {
		t.Fatalf("mime %q err %v", mime, err)
	}
	if b := decodeJPEG(t, out).Bounds(); b.Dx() != 1200 || b.Dy() != 630 {
		t.Fatalf("size = %v, want 1200x630", b)
	}
}

func TestVeryWideImageIsCapped(t *testing.T) {
	out, _, err := Cover(pngBytes(t, 3200, 1600, color.NRGBA{0, 0, 255, 255}), "image/png", false)
	if err != nil {
		t.Fatal(err)
	}
	if b := decodeJPEG(t, out).Bounds(); b.Dx() != MaxWidth || b.Dy() != 800 {
		t.Fatalf("size = %v, want %dx800", b, MaxWidth)
	}
}

func TestSmallSquareAndPortraitBecomeCards(t *testing.T) {
	for name, size := range map[string][2]int{"small": {300, 200}, "square": {800, 800}, "portrait": {600, 900}} {
		out, mime, err := Cover(pngBytes(t, size[0], size[1], color.NRGBA{10, 120, 10, 255}), "image/png", false)
		if err != nil || mime != "image/jpeg" {
			t.Fatalf("%s: mime %q err %v", name, mime, err)
		}
		if b := decodeJPEG(t, out).Bounds(); b.Dx() != CardWidth || b.Dy() != CardHeight {
			t.Fatalf("%s: size = %v, want card", name, b)
		}
	}
}

func TestCardCentresTheImageOverABrighterBackground(t *testing.T) {
	// A dark 180px icon: centre stays dark, the blurred edge is lightened.
	out, _, err := Cover(pngBytes(t, 180, 180, color.NRGBA{20, 20, 20, 255}), "image/png", true)
	if err != nil {
		t.Fatal(err)
	}
	img := decodeJPEG(t, out)
	centre, _, _, _ := img.At(CardWidth/2, CardHeight/2).RGBA()
	edge, _, _, _ := img.At(5, 5).RGBA()
	if centre>>8 > 40 {
		t.Errorf("centre red = %d, want the dark icon", centre>>8)
	}
	if edge <= centre {
		t.Errorf("edge %d should be brighter than centre %d", edge>>8, centre>>8)
	}
}

func TestTransparencyBecomesWhite(t *testing.T) {
	out, _, err := Cover(pngBytes(t, 1200, 630, color.NRGBA{0, 0, 0, 0}), "image/png", false)
	if err != nil {
		t.Fatal(err)
	}
	r, g, b, _ := decodeJPEG(t, out).At(10, 10).RGBA()
	if r>>8 < 245 || g>>8 < 245 || b>>8 < 245 {
		t.Errorf("transparent pixel = %d,%d,%d, want white", r>>8, g>>8, b>>8)
	}
}

func TestUndecodableFormats(t *testing.T) {
	svg := []byte(`<svg xmlns="http://www.w3.org/2000/svg"/>`)
	out, mime, err := Cover(svg, "image/svg+xml", false)
	if err != nil || mime != "image/svg+xml" || !bytes.Equal(out, svg) {
		t.Fatalf("svg cover should pass through, got %q %v", mime, err)
	}
	if _, _, err := Cover(svg, "image/svg+xml", true); err != ErrUndecodable {
		t.Fatalf("svg icon as cover: err = %v, want ErrUndecodable", err)
	}
	if _, _, err := Cover([]byte("not a png"), "image/png", false); err != ErrUndecodable {
		t.Fatalf("corrupt png: err = %v", err)
	}
}

func TestDecompressionBombIsRefused(t *testing.T) {
	// A valid PNG header claiming 20000x20000 pixels.
	var buf bytes.Buffer
	if err := png.Encode(&buf, image.NewGray(image.Rect(0, 0, 1, 1))); err != nil {
		t.Fatal(err)
	}
	data := buf.Bytes()
	// IHDR width/height live at bytes 16..24.
	for i, v := range []byte{0, 0, 0x4e, 0x20, 0, 0, 0x4e, 0x20} {
		data[16+i] = v
	}
	// Keep the IHDR checksum valid so only the size is wrong.
	binary.BigEndian.PutUint32(data[29:33], crc32.ChecksumIEEE(data[12:29]))
	if _, _, err := Cover(data, "image/png", false); err != ErrTooManyPixels {
		t.Fatalf("err = %v, want ErrTooManyPixels", err)
	}
}

func TestTinyIconIsNotACover(t *testing.T) {
	if _, _, err := Cover(pngBytes(t, 8, 8, color.Black), "image/png", true); err != ErrTooSmall {
		t.Fatalf("err = %v, want ErrTooSmall", err)
	}
	// A 32px favicon is enough for a card, as in Shiori.
	if _, _, err := Cover(pngBytes(t, 32, 32, color.Black), "image/png", true); err != nil {
		t.Fatalf("32px icon: %v", err)
	}
	// The same image as a page's own cover is still used.
	if _, _, err := Cover(pngBytes(t, 8, 8, color.Black), "image/png", false); err != nil {
		t.Fatalf("small page cover: %v", err)
	}
}

// icoFile wraps entries (already encoded) in an ICO directory.
func icoFile(entries [][]byte, sizes []int) []byte {
	var buf bytes.Buffer
	binary.Write(&buf, binary.LittleEndian, []uint16{0, 1, uint16(len(entries))})
	offset := 6 + 16*len(entries)
	for i, e := range entries {
		s := byte(sizes[i])
		if sizes[i] >= 256 {
			s = 0
		}
		buf.Write([]byte{s, s, 0, 0})
		binary.Write(&buf, binary.LittleEndian, []uint16{1, 32})
		binary.Write(&buf, binary.LittleEndian, []uint32{uint32(len(e)), uint32(offset)})
		offset += len(e)
	}
	for _, e := range entries {
		buf.Write(e)
	}
	return buf.Bytes()
}

// dib32 is a bottom-up 32-bit icon bitmap of one colour with alpha.
func dib32(size int, c color.NRGBA) []byte {
	var buf bytes.Buffer
	binary.Write(&buf, binary.LittleEndian, []uint32{40, uint32(size), uint32(size * 2)})
	binary.Write(&buf, binary.LittleEndian, []uint16{1, 32})
	binary.Write(&buf, binary.LittleEndian, make([]uint32, 6))
	for i := 0; i < size*size; i++ {
		buf.Write([]byte{c.B, c.G, c.R, c.A})
	}
	buf.Write(make([]byte, ((size+31)/32)*4*size))
	return buf.Bytes()
}

func TestICOPicksTheLargestEntry(t *testing.T) {
	small := dib32(16, color.NRGBA{255, 0, 0, 255})
	large := dib32(128, color.NRGBA{0, 0, 200, 255})
	out, mime, err := Cover(icoFile([][]byte{small, large}, []int{16, 128}), "image/x-icon", true)
	if err != nil || mime != "image/jpeg" {
		t.Fatalf("mime %q err %v", mime, err)
	}
	r, _, b, _ := decodeJPEG(t, out).At(CardWidth/2, CardHeight/2).RGBA()
	if b>>8 < 150 || r>>8 > 60 {
		t.Fatalf("centre = r%d b%d, want the blue 128px entry", r>>8, b>>8)
	}
}

func TestICOWithEmbeddedPNG(t *testing.T) {
	out, _, err := Cover(icoFile([][]byte{pngBytes(t, 256, 256, color.NRGBA{0, 160, 0, 255})}, []int{256}), "image/x-icon", true)
	if err != nil {
		t.Fatal(err)
	}
	_, g, _, _ := decodeJPEG(t, out).At(CardWidth/2, CardHeight/2).RGBA()
	if g>>8 < 120 {
		t.Fatalf("centre green = %d", g>>8)
	}
}

func TestOnlyTinyICOIsRejected(t *testing.T) {
	if _, _, err := Cover(icoFile([][]byte{dib32(8, color.NRGBA{1, 2, 3, 255})}, []int{8}), "image/x-icon", true); err != ErrTooSmall {
		t.Fatalf("err = %v, want ErrTooSmall", err)
	}
	if _, _, err := Cover([]byte{0, 0, 1, 0, 9, 0}, "image/x-icon", true); err != ErrUndecodable {
		t.Fatalf("truncated ico: err = %v", err)
	}
}

func TestCardBackgroundIsSmooth(t *testing.T) {
	// Half black, half white: the blurred background must ramp, not step.
	img := image.NewNRGBA(image.Rect(0, 0, 200, 200))
	for y := 0; y < 200; y++ {
		for x := 0; x < 200; x++ {
			if x >= 100 {
				img.Set(x, y, color.White)
			} else {
				img.Set(x, y, color.Black)
			}
		}
	}
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatal(err)
	}
	out, _, err := Cover(buf.Bytes(), "image/png", true)
	if err != nil {
		t.Fatal(err)
	}
	card := decodeJPEG(t, out)
	// Along the top edge (background only), neighbouring pixels never jump far.
	prev := -1
	for x := 0; x < CardWidth; x += 4 {
		r, _, _, _ := card.At(x, 4).RGBA()
		v := int(r >> 8)
		if prev >= 0 && (v-prev > 24 || prev-v > 24) {
			t.Fatalf("step of %d at x=%d: background is not blurred", v-prev, x)
		}
		prev = v
	}
}

func TestCardMatchesShiori(t *testing.T) {
	// A 180px icon is drawn at 360px (Shiori's 180 in 600x400, doubled), not
	// stretched to fill the card.
	out, _, err := Cover(pngBytes(t, 180, 180, color.NRGBA{200, 20, 20, 255}), "image/png", true)
	if err != nil {
		t.Fatal(err)
	}
	img := decodeJPEG(t, out)
	inside, _, _, _ := img.At(CardWidth/2-170, CardHeight/2).RGBA()
	if inside>>8 < 180 {
		t.Errorf("x-170 red = %d, want inside the 360px icon", inside>>8)
	}
	_, gOut, _, _ := img.At(CardWidth/2-200, CardHeight/2).RGBA()
	if gOut>>8 < 60 {
		t.Errorf("x-200 green = %d, want the lighter background outside the icon", gOut>>8)
	}
	// The background is the icon colour blurred and brightened by +30%: red
	// saturates, green and blue rise from 20 to about 96.
	_, g, _, _ := img.At(10, 10).RGBA()
	if g>>8 < 80 || g>>8 > 115 {
		t.Errorf("background green = %d, want ~96 (+30%% brightness)", g>>8)
	}
}

func TestTransparentIconShowsTheBackground(t *testing.T) {
	// Opaque blue ring with a transparent hole: the hole shows the blurred
	// background (bluish), not a white box.
	icon := image.NewNRGBA(image.Rect(0, 0, 200, 200))
	for y := 0; y < 200; y++ {
		for x := 0; x < 200; x++ {
			if x < 40 || x >= 160 || y < 40 || y >= 160 {
				icon.Set(x, y, color.NRGBA{0, 0, 200, 255})
			}
		}
	}
	var buf bytes.Buffer
	if err := png.Encode(&buf, icon); err != nil {
		t.Fatal(err)
	}
	out, _, err := Cover(buf.Bytes(), "image/png", true)
	if err != nil {
		t.Fatal(err)
	}
	r, _, b, _ := decodeJPEG(t, out).At(CardWidth/2, CardHeight/2).RGBA()
	// White would be r=g=b=255; the blurred ring keeps red clearly below blue.
	if r>>8 > 235 || b>>8 < r>>8+20 {
		t.Errorf("hole = r%d b%d, want the bluish background, not white", r>>8, b>>8)
	}
}
