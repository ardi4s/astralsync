# 0002 — GET share target with a client-side route

- Status: accepted
- Date: 2026-11-22

## Context

The Web Share Target API supports `GET` and `POST`. The spec originally showed a
`POST /share` multipart form. The user explicitly requested:

```json
{
  "action": "/share-target",
  "method": "GET",
  "params": { "title": "title", "text": "text", "url": "url" }
}
```

## Decision

Use **GET `/share-target`** and keep the share flow in the React app. The route
extracts the first valid `http(s)` URL from `url` or `text`, normalizes trailing
prose punctuation, and calls `POST /api/bookmarks` with the existing cookie and
CSRF token. The server validates and deduplicates again.

## Consequences

- A refresh, bookmark, or iOS Shortcut can open the same URL directly.
- The URL is visible in the address bar. That is acceptable: the link is already
  known to the sharer. No page content is sent.
- Very long URLs are bounded by the server at 8192 characters.
- The manifest and the client must stay in sync; both are in this repository and
  covered by the share-target tests.
- The spec’s `/v1` endpoints are kept as aliases for compatibility, but the PWA
  uses `/api`.
