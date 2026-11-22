package auth

import (
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

const (
	// LoginWindow is how long a failed attempt counts against a client.
	LoginWindow = 15 * time.Minute
	// MaxFailuresPerClient locks one client address out after this many failures.
	MaxFailuresPerClient = 5
	// MaxFailuresPerEmail is higher on purpose. It slows guessing spread across
	// many addresses without letting a stranger lock the owner out of their
	// own server by sending a few bad passwords.
	MaxFailuresPerEmail = 20

	sweepThreshold = 4096
)

// LoginLimiter counts failed sign-ins in memory. A restart clears it, which is
// acceptable for a single-operator server.
type LoginLimiter struct {
	mu       sync.Mutex
	failures map[string][]time.Time
	now      func() time.Time
}

func NewLoginLimiter() *LoginLimiter {
	return &LoginLimiter{failures: map[string][]time.Time{}, now: time.Now}
}

// Blocked reports whether any of the keys has used up its allowance, and how
// long until the oldest counted failure expires.
func (l *LoginLimiter) Blocked(client, email string) (bool, time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := l.now()

	var wait time.Duration
	blocked := false
	for key, max := range map[string]int{clientKey(client): MaxFailuresPerClient, emailKey(email): MaxFailuresPerEmail} {
		recent := l.prune(key, now)
		if len(recent) >= max {
			blocked = true
			if d := recent[len(recent)-max].Add(LoginWindow).Sub(now); d > wait {
				wait = d
			}
		}
	}
	return blocked, wait
}

// Fail records one failed attempt for both keys.
func (l *LoginLimiter) Fail(client, email string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := l.now()
	if len(l.failures) > sweepThreshold {
		for key := range l.failures {
			l.prune(key, now)
		}
	}
	for _, key := range []string{clientKey(client), emailKey(email)} {
		l.failures[key] = append(l.prune(key, now), now)
	}
}

// Reset clears the client's own count after a successful sign-in. The per-email
// count is left alone so a correct guess does not erase evidence of guessing.
func (l *LoginLimiter) Reset(client string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.failures, clientKey(client))
}

func (l *LoginLimiter) prune(key string, now time.Time) []time.Time {
	cutoff := now.Add(-LoginWindow)
	kept := l.failures[key][:0]
	for _, at := range l.failures[key] {
		if at.After(cutoff) {
			kept = append(kept, at)
		}
	}
	if len(kept) == 0 {
		delete(l.failures, key)
		return nil
	}
	l.failures[key] = kept
	return kept
}

func clientKey(client string) string { return "ip:" + client }
func emailKey(email string) string   { return "email:" + strings.ToLower(strings.TrimSpace(email)) }

// ClientAddress returns the address to rate-limit on. Behind a reverse proxy
// (ASTRALSYNC_TRUST_PROXY=true) it is the last X-Forwarded-For entry, the one
// the proxy itself appended; earlier entries can be forged by the caller.
func ClientAddress(r *http.Request, trustProxy bool) string {
	if trustProxy {
		if forwarded := r.Header.Get("X-Forwarded-For"); forwarded != "" {
			parts := strings.Split(forwarded, ",")
			if last := strings.TrimSpace(parts[len(parts)-1]); last != "" {
				return last
			}
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}
