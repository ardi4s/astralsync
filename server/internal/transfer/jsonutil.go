package transfer

import (
	"bytes"
	"encoding/json"
	"strconv"
	"strings"
	"time"
)

// jsonObjectKeys returns the top-level keys of a JSON object, or nil when data
// is not an object.
func jsonObjectKeys(data []byte) map[string]json.RawMessage {
	data = bytes.TrimSpace(trimBOM(data))
	if len(data) == 0 || data[0] != '{' {
		return nil
	}
	var m map[string]json.RawMessage
	if json.Unmarshal(data, &m) != nil {
		return nil
	}
	return m
}

// jsonFirstElementKeys returns the keys of the first object of a JSON array, or
// nil when data is not an array of objects.
func jsonFirstElementKeys(data []byte) map[string]json.RawMessage {
	data = bytes.TrimSpace(trimBOM(data))
	if len(data) == 0 || data[0] != '[' {
		return nil
	}
	var list []map[string]json.RawMessage
	if json.Unmarshal(data, &list) != nil || len(list) == 0 {
		return nil
	}
	return list[0]
}

func hasKeys(m map[string]json.RawMessage, keys ...string) bool {
	if m == nil {
		return false
	}
	for _, k := range keys {
		if _, ok := m[k]; !ok {
			return false
		}
	}
	return true
}

// rawInt reads a JSON number or a numeric string.
func rawInt(raw json.RawMessage) int64 {
	s := strings.Trim(strings.TrimSpace(string(raw)), `"`)
	n, err := strconv.ParseInt(s, 10, 64)
	if err != nil {
		f, ferr := strconv.ParseFloat(s, 64)
		if ferr != nil {
			return 0
		}
		return int64(f)
	}
	return n
}

// isoTime reads the date layouts JSON exports use.
func isoTime(s string) time.Time {
	s = strings.TrimSpace(s)
	for _, layout := range []string{time.RFC3339Nano, time.RFC3339, "2006-01-02T15:04:05", "2006-01-02 15:04:05", "2006-01-02"} {
		if t, err := time.Parse(layout, s); err == nil {
			return t.UTC()
		}
	}
	return time.Time{}
}
