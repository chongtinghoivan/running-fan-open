# Changelog

All notable changes to Running Fan are listed here.

## [1.0.0] — 2026-12-08

### Added
- Google sign-in (OIDC, server-side code exchange + JWKS `id_token` verify)
- Tap-to-log loop (10-step increments toward a daily target)
- Daily target setting (default 10,000)
- GitHub-style green-square contribution graph (HKT day boundaries;
  grey = no run, darker green = started, lighter green = target met)
- Read-only share link (view a streak without an account)
- User-uploaded tap-sound library (upload / switch / delete, D1 BLOB storage,
  zero-delay Blob-URL playback)
- Cloudflare Pages + D1 + Pages Functions stack, self-hostable on the free tier

## [0.1.0]
- Initial scaffold, habit graph, and local-storage build.
