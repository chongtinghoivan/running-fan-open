# Contributing

Thanks for making Running Fan better. The bar is: **runnable, tested, documented**.

## Getting set up

```bash
git clone <this-repo>
cd <repo>
npm ci                 # install deps (installs into web/)
npx wrangler pages dev # local dev with D1 + Google mocks
```

See **README.md → Self-hosting** for the full local + Cloudflare setup.

## Conventions

- **Conventional commits**: `feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`.
- Small, reviewable PRs. Update the README for any new user-facing behaviour.
- Keep the repo **self-hostable**: anything personal (your domain, OAuth client,
  D1 UUID) must stay out of committed config — use `.env.example` + env vars.
- If you add a new API route, it must follow the Pages Functions
  `onRequest(context)` signature (see `functions/api/_lib/config.js`).

## Where to file issues

- Bug / feature → GitHub Issues.
- Security → **SECURITY.md** (never a public issue).
