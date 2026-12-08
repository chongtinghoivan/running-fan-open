# Security policy

Report security issues privately — **do not open a public issue**.

- Email the maintainers (see the GitHub profile / repository owner), or use the
  repository's private advisory tool if available.
- Please include: what's affected, steps to reproduce, and any suggested fix.

By default we ask reporters to give us ~30 days to respond before a public
announcement.

## What lives where (by design)

- **Session cookies** are HMAC-signed (`SESSION_SECRET`) — the secret must be
  unique per deployment and ≥ 32 random bytes.
- **Google client secret** is a server-side Pages secret; the client_id is
  public by nature. Code exchange happens server-side only.
- **`id_token` verification** is done server-side against Google's JWKS.
- Never commit real D1 UUIDs, `SESSION_SECRET`, or OAuth secrets to the repo.
