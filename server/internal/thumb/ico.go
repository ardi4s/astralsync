package thumb

import (
	"bytes"
	"encoding/binary"
	"errors"
	"image"
	"image/color"
	"image/png"

	"golang.org/x/image/bmp"
)

var pngSignature = []byte("\x89PNG\r\n\x1a\n")

var errBadICO = errors.New("malformed ico")

// decodeICO returns the largest image in a Windows icon file. Entries are PNG
// (modern icons) or a headerless BMP whose height covers the colour image and
// a 1-bit transparency mask.
func decodeICO(data []byte) (image.Image, error) {
	if len(data) < 6 || binary.LittleEndian.Uint16(data[0:2]) != 0 || binary.LittleEndian.Uint16(data[2:4]) != 1 {
		return nil, errBadICO
	}
	count := int(binary.LittleEndian.Uint16(data[4:6]))
	if count == 0 || len(data) < 6+16*count {
		return nil, errBadICO
	}

	best, bestArea, bestBPP := -1, 0, 0
	for i := 0; i < count; i++ {
		entry := data[6+16*i : 6+16*(i+1)]
		w, h := int(entry[0]), int(entry[1])
		if w == 0 {
			w = 256
		}
		if h == 0 {
			h = 256
		}
		bpp := int(binary.LittleEndian.Uint16(entry[6:8]))
		size := int(binary.LittleEndian.Uint32(entry[8:12]))
		offset := int(binary.LittleEndian.Uint32(entry[12:16]))
		if size <= 0 || offset < 0 || offset > len(data) || size > len(data)-offset {
			continue
		}
		if area := w * h; area > bestArea || (area == bestArea && bpp > bestBPP) {
			best, bestArea, bestBPP = i, area, bpp
		}
	}
	if best < 0 {
		return nil, errBadICO
	}
	entry := data[6+16*best : 6+16*(best+1)]
	size := int(binary.LittleEndian.Uint32(entry[8:12]))
	offset := int(binary.LittleEndian.Uint32(entry[12:16]))
	payload := data[offset : offset+size]

	if bytes.HasPrefix(payload, pngSignature) {
		config, err := png.DecodeConfig(bytes.NewReader(payload))
		if err != nil || int64(config.Width)*int64(config.Height) > maxPixels {
			return nil, errBadICO
		}
		return png.Decode(bytes.NewReader(payload))
	}
	return decodeDIB(payload)
}

// decodeDIB reads the BMP-style entry of an icon. 24- and 32-bit images are
// read directly so the alpha channel and the AND mask are honoured; other
// depths go through the bmp package and lose transparency.
func decodeDIB(dib []byte) (image.Image, error) {
	if len(dib) < 40 {
		return nil, errBadICO
	}
	headerSize := int(binary.LittleEndian.Uint32(dib[0:4]))
	width := int(int32(binary.LittleEndian.Uint32(dib[4:8])))
	height := int(int32(binary.LittleEndian.Uint32(dib[8:12]))) / 2
	bpp := int(binary.LittleEndian.Uint16(dib[14:16]))
	compression := binary.LittleEndian.Uint32(dib[16:20])
	if headerSize < 40 || headerSize > len(dib) || width <= 0 || height <= 0 || width > 256 || height > 256 || compression != 0 {
		return nil, errBadICO
	}

	if bpp == 32 || bpp == 24 {
		return decodeTrueColourDIB(dib[headerSize:], width, height, bpp)
	}

	// Paletted: give the bmp package a file header and the real height.
	colours := int(binary.LittleEndian.Uint32(dib[32:36]))
	if colours == 0 && bpp <= 8 {
		colours = 1 << bpp
	}
	header := make([]byte, 14)
	copy(header, "BM")
	binary.LittleEndian.PutUint32(header[2:6], uint32(14+len(dib)))
	binary.LittleEndian.PutUint32(header[10:14], uint32(14+headerSize+colours*4))
	fixed := append([]byte(nil), dib...)
	binary.LittleEndian.PutUint32(fixed[8:12], uint32(height))
	return bmp.Decode(bytes.NewReader(append(header, fixed...)))
}

func decodeTrueColourDIB(pixels []byte, width, height, bpp int) (image.Image, error) {
	bytesPerPixel := bpp / 8
	stride := (width*bytesPerPixel + 3) &^ 3
	maskStride := ((width + 31) / 32) * 4
	if len(pixels) < stride*height {
		return nil, errBadICO
	}
	mask := pixels[stride*height:]
	hasMask := len(mask) >= maskStride*height

	img := image.NewNRGBA(image.Rect(0, 0, width, height))
	anyAlpha := false
	for y := 0; y < height; y++ {
		row := pixels[(height-1-y)*stride:]
		for x := 0; x < width; x++ {
			p := row[x*bytesPerPixel:]
			a := uint8(255)
			if bpp == 32 {
				a = p[3]
				if a != 0 {
					anyAlpha = true
				}
			}
			img.SetNRGBA(x, y, color.NRGBA{R: p[2], G: p[1], B: p[0], A: a})
		}
	}
	// Old 32-bit icons leave alpha at zero and rely on the mask, like 24-bit ones.
	if bpp == 24 || !anyAlpha {
		for y := 0; y < height; y++ {
			for x := 0; x < width; x++ {
				transparent := false
				if hasMask {
					bit := mask[(height-1-y)*maskStride+x/8] & (0x80 >> (x % 8))
					transparent = bit != 0
				}
				c := img.NRGBAAt(x, y)
				c.A = 255
				if transparent {
					c.A = 0
				}
				img.SetNRGBA(x, y, c)
			}
		}
	}
	return img, nil
}
