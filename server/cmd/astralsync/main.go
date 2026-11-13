package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/astralsync/astralsync/server/internal/api"
	"github.com/astralsync/astralsync/server/internal/auth"
	"github.com/astralsync/astralsync/server/internal/config"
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
	if err := st.Seed(ctx); err != nil {
		logger.Error("seed failed", "error", err)
		os.Exit(1)
	}

	var web http.Handler
	if _, err := os.Stat(cfg.WebDist); err == nil {
		web = webui.New(cfg.WebDist)
	} else {
		logger.Warn("web build not found; serving API only", "path", cfg.WebDist)
	}

	manager := auth.NewManager(st, cfg.AdminToken, cfg.SecureCookies())
	handler := api.New(cfg, st, manager, logger, web)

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
