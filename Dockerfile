# syntax=docker/dockerfile:1

# The web bundle and the Go binary are built on the build machine's platform and
# cross-compiled, so a multi-arch image (amd64, arm64) needs no emulation for them.
FROM --platform=$BUILDPLATFORM oven/bun:1.4.4 AS web
WORKDIR /src
COPY package.json bun.lock ./
COPY web/package.json web/package.json
COPY extension/package.json extension/package.json
COPY packages/design-tokens/package.json packages/design-tokens/package.json
RUN bun install --frozen-lockfile --no-progress --ignore-scripts
COPY packages/design-tokens packages/design-tokens
COPY web web
RUN cd packages/design-tokens && bun run build
RUN cd web && bun run build

FROM --platform=$BUILDPLATFORM golang:1.22-bookworm AS server
ARG TARGETOS=linux
ARG TARGETARCH
WORKDIR /src/server
COPY server/go.mod server/go.sum ./
RUN go mod download
COPY server ./
RUN CGO_ENABLED=0 GOOS=$TARGETOS GOARCH=$TARGETARCH go build -trimpath -ldflags="-s -w" -o /astralsync ./cmd/astralsync

FROM alpine:3.20 AS runtime
LABEL org.opencontainers.image.source="https://github.com/ardi4s/astralsync" \
      org.opencontainers.image.description="AstralSync: self-hosted vault for bookmarks, history and open tabs" \
      org.opencontainers.image.licenses="Apache-2.0"
RUN apk add --no-cache ca-certificates tzdata \
    && addgroup -S app \
    && adduser -S -G app app \
    && mkdir -p /data \
    && chown app:app /data
COPY --from=server /astralsync /usr/local/bin/astralsync
COPY --from=web /src/web/dist /app/web/dist
WORKDIR /app
ENV ASTRALSYNC_ADDR=:8080 \
    ASTRALSYNC_DB_PATH=/data/astralsync.db \
    ASTRALSYNC_WEB_DIST=/app/web/dist
USER app
VOLUME ["/data"]
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null || exit 1
ENTRYPOINT ["/usr/local/bin/astralsync"]
