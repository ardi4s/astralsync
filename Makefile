SHELL := /bin/bash
.DEFAULT_GOAL := help

.PHONY: help install tokens build test typecheck audit dev dev-server dev-web dev-extension \
	demo-up demo-down docker-build fmt clean

help:
	@echo "AstralSync"
	@echo "  make install       Install workspaces with Bun"
	@echo "  make build         Tokens, web, Chrome and Firefox extension"
	@echo "  make test          Go, web and extension tests"
	@echo "  make typecheck     Web and extension TypeScript"
	@echo "  make audit         Token and raw-color audit"
	@echo "  make dev-server    Build web, then serve on :8080"
	@echo "  make dev-web       Vite dev server on :4321 (API proxy to :8080)"
	@echo "  make dev-extension WXT Chrome dev build"
	@echo "  make demo-up       Docker Compose demo on :8080"
	@echo "  make demo-down     Stop the Compose demo"
	@echo "  make docker-build  Build the production image"
	@echo "  make fmt           gofmt + Prettier"

install:
	bun install

tokens:
	cd packages/design-tokens && bun run build

build: tokens
	cd web && bun run build
	cd extension && bun run build:chrome && bun run build:firefox && bun run build:edge

test:
	cd server && go test ./...
	cd web && bun run test
	cd extension && bun run test

typecheck:
	cd web && bun run typecheck
	cd extension && bun run typecheck

audit:
	bun run audit:tokens

dev-server: tokens
	cd web && bun run build
	cd server && go run ./cmd/astralsync

dev-web:
	cd web && bun run dev

dev-extension:
	cd extension && bun run dev

demo-up:
	docker compose up --build

demo-down:
	docker compose down

docker-build:
	docker build -t astralsync:local .

fmt:
	gofmt -w server
	cd web && bun run format

clean:
	rm -rf web/dist extension/.output extension/.wxt node_modules/.cache
