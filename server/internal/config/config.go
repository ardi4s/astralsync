package config

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

type Config struct {
	Addr          string
	DBPath        string
	PublicURL     string
	OwnerEmail    string
	OwnerPassword string
	TrustProxy    bool
	// LogLevel is debug, info, warn or error. Debug also logs web asset and health requests.
	LogLevel             string
	HistoryRetentionDays int
	TabTTL               time.Duration
	WebDist              string
	MediaDir             string
	CORSOrigins          []string
	// ImportMaxMB caps an uploaded import file (R19.12). Zero means 10.
	ImportMaxMB int
	// DemoLogin shows the owner email and password on the sign-in page (R16.11).
	// Only for a public demo vault; off by default.
	DemoLogin bool
	// DemoResetMinutes is how often the demo vault is reset, shown on the sign-in
	// page. Zero says nothing. The reset itself runs outside the server.
	DemoResetMinutes int
}

func Load() (Config, error) {
	cfg := Config{
		Addr:                 getenv("ASTRALSYNC_ADDR", ":8080"),
		DBPath:               getenv("ASTRALSYNC_DB_PATH", "./astralsync.db"),
		PublicURL:            strings.TrimRight(getenv("ASTRALSYNC_PUBLIC_URL", "http://localhost:8080"), "/"),
		OwnerEmail:           strings.TrimSpace(os.Getenv("ASTRALSYNC_OWNER_EMAIL")),
		OwnerPassword:        strings.TrimSpace(os.Getenv("ASTRALSYNC_OWNER_PASSWORD")),
		TrustProxy:           getbool("ASTRALSYNC_TRUST_PROXY", false),
		LogLevel:             strings.ToLower(strings.TrimSpace(os.Getenv("ASTRALSYNC_LOG_LEVEL"))),
		HistoryRetentionDays: getint("ASTRALSYNC_HISTORY_RETENTION_DAYS", 30),
		TabTTL:               time.Duration(getint("ASTRALSYNC_TAB_TTL_SECONDS", 120)) * time.Second,
		WebDist:              getenv("ASTRALSYNC_WEB_DIST", "../web/dist"),
		ImportMaxMB:          getint("ASTRALSYNC_IMPORT_MAX_MB", 10),
		DemoLogin:            getbool("ASTRALSYNC_DEMO_LOGIN", false),
		DemoResetMinutes:     getint("ASTRALSYNC_DEMO_RESET_MINUTES", 0),
		CORSOrigins:          split(getenv("ASTRALSYNC_CORS_ORIGINS", "http://localhost:4321,http://localhost:5173")),
	}

	cfg.MediaDir = getenv("ASTRALSYNC_MEDIA_DIR", filepath.Join(filepath.Dir(cfg.DBPath), "media"))

	switch cfg.LogLevel {
	case "":
		cfg.LogLevel = "info"
	case "debug", "info", "warn", "error":
	default:
		return Config{}, errors.New("ASTRALSYNC_LOG_LEVEL must be debug, info, warn or error")
	}

	if cfg.OwnerEmail == "" {
		return Config{}, errors.New("ASTRALSYNC_OWNER_EMAIL is required")
	}
	if cfg.OwnerPassword == "" {
		return Config{}, errors.New("ASTRALSYNC_OWNER_PASSWORD is required")
	}
	if len(cfg.OwnerPassword) < 8 {
		return Config{}, errors.New("ASTRALSYNC_OWNER_PASSWORD must be at least 8 characters")
	}
	if cfg.HistoryRetentionDays < 1 || cfg.HistoryRetentionDays > 365 {
		return Config{}, fmt.Errorf("ASTRALSYNC_HISTORY_RETENTION_DAYS must be between 1 and 365")
	}
	if cfg.ImportMaxMB < 1 || cfg.ImportMaxMB > 200 {
		return Config{}, fmt.Errorf("ASTRALSYNC_IMPORT_MAX_MB must be between 1 and 200")
	}
	if cfg.DemoResetMinutes < 0 || cfg.DemoResetMinutes > 1440 {
		return Config{}, fmt.Errorf("ASTRALSYNC_DEMO_RESET_MINUTES must be between 0 and 1440")
	}
	if cfg.TabTTL < 30*time.Second {
		return Config{}, fmt.Errorf("ASTRALSYNC_TAB_TTL_SECONDS must be at least 30")
	}
	return cfg, nil
}

// ImportMaxBytes is the largest import file the server reads.
func (c Config) ImportMaxBytes() int64 {
	if c.ImportMaxMB <= 0 {
		return 10 << 20
	}
	return int64(c.ImportMaxMB) << 20
}

func (c Config) SecureCookies() bool {
	return strings.HasPrefix(c.PublicURL, "https://")
}

func getenv(key, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return fallback
}

func getbool(key string, fallback bool) bool {
	value := strings.TrimSpace(os.Getenv(key))
	if value == "" {
		return fallback
	}
	parsed, err := strconv.ParseBool(value)
	if err != nil {
		return fallback
	}
	return parsed
}

func getint(key string, fallback int) int {
	value := strings.TrimSpace(os.Getenv(key))
	if value == "" {
		return fallback
	}
	parsed, err := strconv.Atoi(value)
	if err != nil {
		return fallback
	}
	return parsed
}

func split(value string) []string {
	var out []string
	for _, part := range strings.Split(value, ",") {
		if trimmed := strings.TrimSpace(part); trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}
