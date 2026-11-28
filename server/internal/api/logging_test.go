package api_test

import (
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"
)

func TestRequestLogCarriesStatusAndReason(t *testing.T) {
	env := newEnv(t)

	// A request with a revoked or unknown device key says why it failed, and
	// the request id in the body matches the one in the log.
	request, _ := http.NewRequest(http.MethodGet, env.server.URL+"/api/sync/changes?since=0", nil)
	request.Header.Set("Authorization", "Bearer not-a-real-key")
	response, err := http.DefaultClient.Do(request)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusUnauthorized {
		t.Fatalf("status = %d", response.StatusCode)
	}
	var body struct {
		Error struct {
			RequestID string `json:"requestId"`
		} `json:"error"`
	}
	payload, _ := io.ReadAll(response.Body)
	if err := json.Unmarshal(payload, &body); err != nil {
		t.Fatal(err)
	}

	var line string
	for _, candidate := range strings.Split(env.logs.String(), "\n") {
		if strings.Contains(candidate, "path=/api/sync/changes") {
			line = candidate
		}
	}
	for _, want := range []string{
		"level=WARN", "status=401", "error_code=unauthorized",
		`auth_error="device key unknown or revoked"`,
		"request_id=" + body.Error.RequestID,
	} {
		if !strings.Contains(line, want) {
			t.Errorf("log line missing %q: %s", want, line)
		}
	}
	if strings.Contains(line, "not-a-real-key") {
		t.Errorf("log line leaks the key: %s", line)
	}
}

func TestRequestLogNamesTheDevice(t *testing.T) {
	env := newEnv(t)
	key := env.deviceKey(t)
	response := env.asDevice(t, key, http.MethodPost, "/api/sync/tabs", map[string]any{"tabs": []any{}})
	response.Body.Close()
	if response.StatusCode != http.StatusOK {
		t.Fatalf("status = %d", response.StatusCode)
	}
	logs := env.logs.String()
	for _, want := range []string{"path=/api/sync/tabs", "status=200", "auth=device", "device=", "stored=0", "complete=true"} {
		if !strings.Contains(logs, want) {
			t.Errorf("logs missing %q:\n%s", want, logs)
		}
	}
	if strings.Contains(logs, key) {
		t.Error("logs contain the device key")
	}
}
