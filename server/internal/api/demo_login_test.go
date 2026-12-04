package api_test

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"github.com/astralsync/astralsync/server/internal/config"
)

func TestDemoLoginIsHiddenByDefault(t *testing.T) {
	env := newEnv(t)
	response, err := http.Get(env.server.URL + "/api/auth/demo")
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusNotFound {
		t.Fatalf("status = %d, want 404", response.StatusCode)
	}
	if me := getMeDemo(t, env); me {
		t.Fatal("me.demo = true without ASTRALSYNC_DEMO_LOGIN")
	}
}

func TestDemoLoginShowsTheOwnerAccountWhenOn(t *testing.T) {
	env := newEnvWithConfig(t, func(cfg *config.Config) {
		cfg.DemoLogin = true
		cfg.DemoResetMinutes = 60
	})
	for _, prefix := range []string{"/api", "/v1"} {
		// No cookie: the sign-in page asks before anyone is signed in.
		response, err := http.Get(env.server.URL + prefix + "/auth/demo")
		if err != nil {
			t.Fatal(err)
		}
		var body struct {
			Email        string `json:"email"`
			Password     string `json:"password"`
			ResetMinutes int    `json:"resetMinutes"`
		}
		err = json.NewDecoder(response.Body).Decode(&body)
		response.Body.Close()
		if err != nil {
			t.Fatal(err)
		}
		if response.StatusCode != http.StatusOK {
			t.Fatalf("%s status = %d", prefix, response.StatusCode)
		}
		if response.Header.Get("Cache-Control") != "no-store" {
			t.Fatalf("%s Cache-Control = %q", prefix, response.Header.Get("Cache-Control"))
		}
		if body.Email != "test@example.com" || body.Password != "test-password" || body.ResetMinutes != 60 {
			t.Fatalf("%s body = %+v", prefix, body)
		}
	}
	if !getMeDemo(t, env) {
		t.Fatal("me.demo = false with ASTRALSYNC_DEMO_LOGIN on")
	}
	if strings.Contains(env.logs.String(), "test-password") {
		t.Fatal("the demo password reached the log")
	}
}

func getMeDemo(t *testing.T, env *testEnv) bool {
	t.Helper()
	response, err := env.client.Get(env.server.URL + "/api/auth/me")
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	var me struct {
		Demo bool `json:"demo"`
	}
	if err := json.NewDecoder(response.Body).Decode(&me); err != nil {
		t.Fatal(err)
	}
	return me.Demo
}
