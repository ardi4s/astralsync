package transfer

import "bytes"

// formats is ordered: specific signatures first, loose ones last.
var formats []*Format

func register(f *Format) { formats = append(formats, f) }

// Formats returns the importers in detection order.
func Formats() []*Format { return formats }

// ByID finds an importer by its ID.
func ByID(id string) *Format {
	for _, f := range formats {
		if f.ID == id {
			return f
		}
	}
	return nil
}

// Detect returns the first importer that recognises data, or nil.
func Detect(data []byte) *Format {
	data = trimBOM(data)
	for _, f := range formats {
		if f.Detect(data) {
			return f
		}
	}
	return nil
}

func trimBOM(data []byte) []byte { return bytes.TrimPrefix(data, []byte("\xef\xbb\xbf")) }

// head returns the first n bytes, lower-cased, for signature checks.
func head(data []byte, n int) string {
	if len(data) > n {
		data = data[:n]
	}
	return string(bytes.ToLower(data))
}
