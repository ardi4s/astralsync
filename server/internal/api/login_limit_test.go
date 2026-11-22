package api_test

import (
	"bytes"
	"encoding/json"
	"net/http"
	"strconv"
	"testing"

	"github.com/astralsync/astralsync/server/internal/auth"
	"github.com/astralsync/astralsync/server/internal/config"
)

// attempt posts to the login endpoint without cookies and returns the status
// and Retry-After header.
func attempt(t *testing.T, env *testEnv, password, forwardedFor string) (int, string) {
	t.Helper()
	body, _ := json.Marshal(map[string]string{"email": "test@example.com", "password": password})
	request, err := http.NewRequest(http.MethodPost, env.server.URL+"/api/auth/login", bytes.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	request.Header.Set("Content-Type", "application/json")
	if forwardedFor != "" {
		request.Header.Set("X-Forwarded-For", forwardedFor)
	}
	response, err := http.DefaultClient.Do(request)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	return response.StatusCode, response.Header.Get("Retry-After")
}

func TestLoginLocksOutAfterRepeatedFailures(t *testing.T) {
	env := newEnv(t)
	for i := 0; i < auth.MaxFailuresPerClient; i++ {
		if status, _ := attempt(t, env, "wrong", ""); status != http.StatusUnauthorized {
			t.Fatalf("attempt %d status = %d, want 401", i+1, status)
		}
	}

	// Even the correct password is refused while locked out.
	status, retry := attempt(t, env, "test-password", "")
	if status != http.StatusTooManyRequests {
		t.Fatalf("locked-out status = %d, want 429", status)
	}
	seconds, err := strconv.Atoi(retry)
	if err != nil || seconds <= 0 || seconds > int(auth.LoginWindow.Seconds())+1 {
		t.Fatalf("Retry-After = %q", retry)
	}
}

func TestSuccessfulLoginResetsTheCount(t *testing.T) {
	env := newEnv(t)
	for i := 0; i < auth.MaxFailuresPerClient-1; i++ {
		attempt(t, env, "wrong", "")
	}
	if status, _ := attempt(t, env, "test-password", ""); status != http.StatusOK {
		t.Fatalf("correct password status = %d", status)
	}
	// A fresh allowance: four more failures still do not lock out.
	for i := 0; i < auth.MaxFailuresPerClient-1; i++ {
		attempt(t, env, "wrong", "")
	}
	if status, _ := attempt(t, env, "test-password", ""); status != http.StatusOK {
		t.Fatalf("status after reset = %d, want 200", status)
	}
}

func TestForwardedForIsIgnoredUnlessProxyIsTrusted(t *testing.T) {
	env := newEnv(t) // TrustProxy is false
	for i := 0; i < auth.MaxFailuresPerClient; i++ {
		// A forged header must not buy a fresh allowance on every request.
		attempt(t, env, "wrong", "198.51.100."+strconv.Itoa(i))
	}
	if status, _ := attempt(t, env, "wrong", "203.0.113.200"); status != http.StatusTooManyRequests {
		t.Fatalf("spoofed X-Forwarded-For bypassed the limit: status %d", status)
	}
}

func TestEachProxiedClientHasItsOwnAllowance(t *testing.T) {
	env := newEnvWithConfig(t, func(c *config.Config) { c.TrustProxy = true })
	for i := 0; i < auth.MaxFailuresPerClient; i++ {
		attempt(t, env, "wrong", "192.0.2.1, 203.0.113.7")
	}
	if status, _ := attempt(t, env, "test-password", "192.0.2.1, 203.0.113.7"); status != http.StatusTooManyRequests {
		t.Fatalf("locked client status = %d, want 429", status)
	}
	if status, _ := attempt(t, env, "test-password", "192.0.2.1, 203.0.113.8"); status != http.StatusOK {
		t.Fatalf("a different client behind the proxy was blocked: %d", status)
	}
}

func TestValidationErrorsDoNotCountAsFailures(t *testing.T) {
	env := newEnv(t)
	for i := 0; i < auth.MaxFailuresPerClient+2; i++ {
		body, _ := json.Marshal(map[string]string{"email": "test@example.com"})
		response, err := http.Post(env.server.URL+"/api/auth/login", "application/json", bytes.NewReader(body))
		if err != nil {
			t.Fatal(err)
		}
		response.Body.Close()
		if response.StatusCode != http.StatusBadRequest {
			t.Fatalf("status = %d, want 400", response.StatusCode)
		}
	}
	if status, _ := attempt(t, env, "test-password", ""); status != http.StatusOK {
		t.Fatalf("malformed requests locked out a valid sign-in: %d", status)
	}
}
