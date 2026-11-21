# 0003 — Hashed device keys, paired by short code

- Status: accepted
- Date: 2026-11-22

## Context

An extension cannot use the HttpOnly web session. It needs a durable credential.
Shipping the owner bootstrap token to the extension would make revocation
impossible and expose the owner credential to every browser profile.

## Decision

- The web session creates a short-lived, single-use six-digit pairing code.
- The extension exchanges the code for a random `st_…` key at pairing time.
- The server stores only SHA-256 of the key and a short display prefix.
- Every device request is bearer-authenticated and updates `last_seen_at`.
- Revocation sets `revoked_at`; the key is rejected on the next request.

## Consequences

- Leaking the SQLite file does not reveal usable device keys.
- A user must re-pair after revocation.
- Six-digit codes are low entropy but expire after 10 minutes and are single-use;
  the endpoint is intended for a trusted local network or a rate-limited proxy.
- Future work: scope keys by capability and rotate them.
