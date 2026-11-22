package auth

import (
	"net/http/httptest"
	"testing"
	"time"
)

func limiterAt(start time.Time) (*LoginLimiter, *time.Time) {
	clock := start
	l := NewLoginLimiter()
	l.now = func() time.Time { return clock }
	return l, &clock
}

func TestBlocksAfterFiveFailuresFromOneClient(t *testing.T) {
	l, _ := limiterAt(time.Unix(1_000_000, 0))
	for i := 0; i < MaxFailuresPerClient-1; i++ {
		l.Fail("1.1.1.1", "a@example.com")
		if blocked, _ := l.Blocked("1.1.1.1", "a@example.com"); blocked {
			t.Fatalf("blocked after only %d failures", i+1)
		}
	}
	l.Fail("1.1.1.1", "a@example.com")
	blocked, wait := l.Blocked("1.1.1.1", "a@example.com")
	if !blocked || wait <= 0 || wait > LoginWindow {
		t.Fatalf("blocked=%v wait=%v", blocked, wait)
	}
}

func TestOtherClientsAreNotBlockedByOneClient(t *testing.T) {
	l, _ := limiterAt(time.Unix(1_000_000, 0))
	for i := 0; i < MaxFailuresPerClient; i++ {
		l.Fail("1.1.1.1", "different"+string(rune('a'+i))+"@example.com")
	}
	if blocked, _ := l.Blocked("1.1.1.1", "fresh@example.com"); !blocked {
		t.Fatal("offending client should be blocked whatever email it tries")
	}
	if blocked, _ := l.Blocked("2.2.2.2", "fresh@example.com"); blocked {
		t.Fatal("an unrelated client was blocked")
	}
}

func TestFailuresExpireAfterTheWindow(t *testing.T) {
	l, clock := limiterAt(time.Unix(1_000_000, 0))
	for i := 0; i < MaxFailuresPerClient; i++ {
		l.Fail("1.1.1.1", "a@example.com")
	}
	*clock = clock.Add(LoginWindow - time.Second)
	if blocked, _ := l.Blocked("1.1.1.1", "a@example.com"); !blocked {
		t.Fatal("block lifted too early")
	}
	*clock = clock.Add(2 * time.Second)
	if blocked, _ := l.Blocked("1.1.1.1", "a@example.com"); blocked {
		t.Fatal("block did not lift after the window")
	}
}

func TestRetryAfterTracksTheOldestCountedFailure(t *testing.T) {
	l, clock := limiterAt(time.Unix(1_000_000, 0))
	for i := 0; i < MaxFailuresPerClient; i++ {
		l.Fail("1.1.1.1", "a@example.com")
		*clock = clock.Add(time.Minute)
	}
	_, wait := l.Blocked("1.1.1.1", "a@example.com")
	want := LoginWindow - time.Duration(MaxFailuresPerClient)*time.Minute
	if wait != want {
		t.Fatalf("wait = %v, want %v", wait, want)
	}
}

func TestEmailCapIsHigherAndSpansClients(t *testing.T) {
	l, _ := limiterAt(time.Unix(1_000_000, 0))
	for i := 0; i < MaxFailuresPerEmail-1; i++ {
		l.Fail("10.0.0."+string(rune('a'+i%26))+string(rune('a'+i/26)), "Owner@Example.com")
	}
	if blocked, _ := l.Blocked("9.9.9.9", "owner@example.com"); blocked {
		t.Fatal("blocked before the per-email cap")
	}
	l.Fail("8.8.8.8", " owner@example.com ")
	if blocked, _ := l.Blocked("9.9.9.9", "OWNER@example.com"); !blocked {
		t.Fatal("per-email cap should apply across clients and ignore case and spaces")
	}
}

func TestSuccessClearsOnlyTheClientCount(t *testing.T) {
	l, _ := limiterAt(time.Unix(1_000_000, 0))
	for i := 0; i < MaxFailuresPerClient; i++ {
		l.Fail("1.1.1.1", "a@example.com")
	}
	l.Reset("1.1.1.1")
	if blocked, _ := l.Blocked("1.1.1.1", "other@example.com"); blocked {
		t.Fatal("client still blocked after a successful sign-in")
	}
	if got := len(l.failures[emailKey("a@example.com")]); got != MaxFailuresPerClient {
		t.Fatalf("email history = %d, want it kept", got)
	}
}

func TestClientAddress(t *testing.T) {
	req := httptest.NewRequest("POST", "/", nil)
	req.RemoteAddr = "172.18.0.5:51234"
	req.Header.Set("X-Forwarded-For", "6.6.6.6, 203.0.113.9")

	if got := ClientAddress(req, false); got != "172.18.0.5" {
		t.Fatalf("untrusted proxy: %q, want the socket address", got)
	}
	if got := ClientAddress(req, true); got != "203.0.113.9" {
		t.Fatalf("trusted proxy: %q, want the last (proxy-appended) entry", got)
	}

	req.Header.Del("X-Forwarded-For")
	if got := ClientAddress(req, true); got != "172.18.0.5" {
		t.Fatalf("no header: %q", got)
	}
}
