package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/astralsync/astralsync/server/internal/api"
	"github.com/astralsync/astralsync/server/internal/auth"
	"github.com/astralsync/astralsync/server/internal/config"
	"github.com/astralsync/astralsync/server/internal/media"
	"github.com/astralsync/astralsync/server/internal/store"
	"github.com/astralsync/astralsync/server/internal/webui"
)

func main() {
	logger := slog.New(slog.NewTextHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo}))
	slog.SetDefault(logger)

	cfg, err := config.Load()
	if err != nil {
		logger.Error("configuration error", "error", err)
		os.Exit(1)
	}
	var level slog.Level
	_ = level.UnmarshalText([]byte(cfg.LogLevel))
	logger = slog.New(slog.NewTextHandler(os.Stdout, &slog.HandlerOptions{Level: level}))
	slog.SetDefault(logger)
	logger.Info("starting", "log_level", cfg.LogLevel, "trust_proxy", cfg.TrustProxy,
		"history_retention_days", cfg.HistoryRetentionDays, "tab_ttl", cfg.TabTTL.String(),
		"cors_origins", len(cfg.CORSOrigins), "media_dir", cfg.MediaDir, "web_dist", cfg.WebDist)

	st, err := store.Open(cfg.DBPath)
	if err != nil {
		logger.Error("database open failed", "error", err)
		os.Exit(1)
	}
	defer st.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	if err := st.Migrate(ctx); err != nil {
		logger.Error("migration failed", "error", err)
		os.Exit(1)
	}
	logger.Info("database ready", "path", cfg.DBPath)
	if err := st.Seed(ctx); err != nil {
		logger.Error("seed failed", "error", err)
		os.Exit(1)
	}

	// Hash the password from env and upsert owner credentials.
	// This runs every startup so changing the env immediately takes effect.
	passwordHash, err := auth.HashPassword(cfg.OwnerPassword)
	if err != nil {
		logger.Error("failed to hash password", "error", err)
		os.Exit(1)
	}
	email := strings.ToLower(strings.TrimSpace(cfg.OwnerEmail))
	if err := st.EnsureOwnerCredentials(ctx, email, passwordHash); err != nil {
		logger.Error("failed to set owner credentials", "error", err)
		os.Exit(1)
	}
	logger.Info("owner credentials ready", "email", email)
	if cfg.DemoLogin {
		logger.Warn("demo login is on: the sign-in page shows the owner email and password",
			"reset_minutes", cfg.DemoResetMinutes)
	}

	var web http.Handler
	if _, err := os.Stat(cfg.WebDist); err == nil {
		web = webui.New(cfg.WebDist)
	} else {
		logger.Warn("web build not found; serving API only", "path", cfg.WebDist)
	}

	var imageCache *media.Store
	if cache, err := media.New(cfg.MediaDir); err != nil {
		logger.Warn("image cache disabled", "error", err)
	} else {
		imageCache = cache
	}

	manager := auth.NewManager(st, cfg.SecureCookies())
	apiServer := api.NewServer(cfg, st, manager, logger, web, api.Options{Media: imageCache})
	handler := apiServer.Handler()

	server := &http.Server{
		Addr:              cfg.Addr,
		Handler:           handler,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	stop, cancelStop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer cancelStop()

	// Fetch covers for bookmarks saved before image caching existed.
	go apiServer.BackfillMedia(stop)

	// Drop tombstones and change-log entries past the retention window. It is
	// safe to run repeatedly: once at start, then daily.
	go func() {
		purge := func() {
			result, err := apiServer.PurgeExpired(stop, time.Now())
			if err != nil {
				logger.Warn("retention purge failed", "error", err)
				return
			}
			if result.ChangeEntries+result.Bookmarks+result.Folders+result.History > 0 {
				logger.Info("retention purge", "changes", result.ChangeEntries,
					"bookmarks", result.Bookmarks, "folders", result.Folders, "history", result.History)
			}
		}
		purge()
		ticker := time.NewTicker(24 * time.Hour)
		defer ticker.Stop()
		for {
			select {
			case <-stop.Done():
				return
			case <-ticker.C:
				purge()
			}
		}
	}()

	go func() {
		logger.Info("AstralSync listening", "addr", cfg.Addr, "db", cfg.DBPath, "public_url", cfg.PublicURL)
		if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			logger.Error("server failed", "error", err)
			cancelStop()
		}
	}()

	<-stop.Done()
	shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer shutdownCancel()
	if err := server.Shutdown(shutdownCtx); err != nil {
		logger.Error("shutdown failed", "error", err)
	}
}
