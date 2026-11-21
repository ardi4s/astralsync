# 0001 — React + Vite for the PWA

- Status: accepted
- Date: 2026-11-22

## Context

The dashboard and share page are authenticated, app-like screens. The share
target needs client-side authentication, CSRF retrieval, and a POST; the
dashboard needs React Query, dialogs, toasts, and route guards. One client
component tree keeps those flows on a single auth and state path.

The product direction is a React SPA with Vite and Tailwind.

## Decision

Use **React 19 + Vite 8 + Tailwind 4 + React Router 7** as a client-rendered
SPA. The Go server serves `web/dist` with an SPA fallback.

## Consequences

- The share route is a normal React route; auth and CSRF are one code path.
- Vite’s dev proxy makes `/api` local development trivial.
- The trade-off is a larger initial JS bundle than a static marketing page. The
  dashboard is authenticated and app-like, so this is acceptable.
- Spec, design, and task documents were updated before the implementation was
  moved; `tokens.json` remains the only visual source of truth.
