package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/astralsync/astralsync/server/internal/model"
	"github.com/astralsync/astralsync/server/internal/store"
)

const CookieName = "astralsync_session"

var ErrUnauthorized = errors.New("unauthorized")

type Principal struct {
	Owner   model.Owner
	Session *model.Session
	Device  *model.Device
}

func (p Principal) IsWeb() bool {
	return p.Session != nil
}

type Manager struct {
	Store      *store.Store
	AdminToken string
	Secure     bool
}

func NewManager(st *store.Store, adminToken string, secure bool) *Manager {
	return &Manager{Store: st, AdminToken: adminToken, Secure: secure}
}

func (m *Manager) Login(ctx context.Context, token string) (model.Session, string, error) {
	if subtle.ConstantTimeCompare([]byte(token), []byte(m.AdminToken)) != 1 {
		return model.Session{}, "", ErrUnauthorized
	}

	owner, err := m.Store.Owner(ctx)
	if err != nil {
		return model.Session{}, "", err
	}

	raw, err := randomSecret("as_")
	if err != nil {
		return model.Session{}, "", err
	}
	csrf, err := randomSecret("csrf_")
	if err != nil {
		return model.Session{}, "", err
	}

	expires := time.Now().UTC().Add(7 * 24 * time.Hour)
	id, err := m.Store.CreateSession(ctx, owner.ID, HashToken(raw), csrf, expires)
	if err != nil {
		return model.Session{}, "", err
	}

	return model.Session{
		ID:        id,
		OwnerID:   owner.ID,
		Owner:     owner,
		CSRFToken: csrf,
		ExpiresAt: expires,
	}, raw, nil
}

func (m *Manager) SetCookie(w http.ResponseWriter, token string) {
	http.SetCookie(w, &http.Cookie{
		Name:     CookieName,
		Value:    token,
		Path:     "/",
		HttpOnly: true,
		Secure:   m.Secure,
		SameSite: http.SameSiteLaxMode,
		Expires:  time.Now().UTC().Add(7 * 24 * time.Hour),
		MaxAge:   7 * 24 * 60 * 60,
	})
}

func (m *Manager) ClearCookie(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{
		Name:     CookieName,
		Value:    "",
		Path:     "/",
		HttpOnly: true,
		Secure:   m.Secure,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   -1,
		Expires:  time.Unix(1, 0),
	})
}

func (m *Manager) Authenticate(r *http.Request) (Principal, error) {
	// A device key takes precedence over a browser cookie. Extension requests can
	// carry the dashboard cookie for the same host; treating that as a web
	// session would force CSRF on a correctly bearer-authenticated sync request.
	// An explicitly supplied but invalid bearer must not silently fall back to
	// the cookie: a revoked device stays revoked even in a signed-in browser.
	header := r.Header.Get("Authorization")
	if strings.HasPrefix(header, "Bearer ") {
		token := strings.TrimSpace(strings.TrimPrefix(header, "Bearer "))
		if token == "" {
			return Principal{}, ErrUnauthorized
		}
		device, err := m.Store.DeviceByAPIKeyHash(r.Context(), HashToken(token))
		if err != nil {
			return Principal{}, ErrUnauthorized
		}
		m.Store.TouchDevice(r.Context(), device.Device.ID)
		return Principal{
			Owner:  device.Owner,
			Device: &device.Device,
		}, nil
	}

	if cookie, err := r.Cookie(CookieName); err == nil && cookie.Value != "" {
		session, err := m.Store.SessionByHash(r.Context(), HashToken(cookie.Value))
		if err == nil {
			return Principal{
				Owner:   session.Owner,
				Session: &session,
			}, nil
		}
	}

	return Principal{}, ErrUnauthorized
}

func (m *Manager) ValidCSRF(r *http.Request, session model.Session) bool {
	header := r.Header.Get("X-CSRF-Token")
	if header == "" || session.CSRFToken == "" {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(header), []byte(session.CSRFToken)) == 1
}

func (m *Manager) Logout(ctx context.Context, r *http.Request) error {
	if cookie, err := r.Cookie(CookieName); err == nil && cookie.Value != "" {
		return m.Store.DeleteSessionByHash(ctx, HashToken(cookie.Value))
	}
	return nil
}

func HashToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func randomSecret(prefix string) (string, error) {
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return prefix + base64.RawURLEncoding.EncodeToString(buf), nil
}
