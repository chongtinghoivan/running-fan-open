# 🏃 Running Fan

**Make every step count.** A free, self-hostable running-habit web app:
tap to log 10 steps at a time, work toward a daily goal, and watch your
streak grow on a GitHub-style **green-square contribution graph** —
all running on **100% free Cloudflare infrastructure**.

> Open source (MIT). No accounts to create, no server to babysit, no monthly
> bill. Sign in with Google, tap "10 Steps!" all day, and share your streak
> with a link.

---

## What you get

- **Tap-to-log loop** — one big button adds 10 steps toward today's target.
- **Daily target** — configurable (default 10,000). Hitting it flips the
  day's square to *lighter* green (positive-energy colour logic).
- **Contribution graph** — a year of days, HKT day boundaries, GitHub-style:
  - `grey` = no run
  - `darker green` = started, target not met
  - `lighter green` = target met 🎉
- **Read-only share link** — hand anyone a URL that renders your graph with
  no account needed.
- **Custom tap sound** — upload your own audio file (mp3/wav/…), switch
  between your uploads and the built-in beep. Zero-delay playback.
- **Google sign-in** — passwordless, server-side OIDC, no password to store.

## Live demo

See it in action:

| Tap-to-log in action (your phone screen-capture) | The green-square contribution graph |
|---|---|
| <p align="center"><img src="docs/running-fan-demo.gif" width="220" alt="Running Fan demo: tapping 10 steps flips the day's square" /></p> | <img src="docs/running-fan-graph.png" width="520" alt="A year of running days as a GitHub-style contribution graph with green squares" /> |

- **A live instance to peek at** (read-only, no account needed): 
  [runningfan.ivanchong.com](https://runningfan.ivanchong.com) — e.g. the 
  [owner's running log](https://runningfan.ivanchong.com/share/fdd17e55cfb444f585a2a88051eb83a5).
- **Video post:** the creator posted a walkthrough on 
  [LinkedIn](https://lnkd.in/p/gnuWNjGy).

When you self-host, your instance lives at `https://<your-project>.pages.dev`.

## Tech stack (all free tier)

| Layer | What | Cost |
|---|---|---|
| Hosting + API | Cloudflare **Pages** + **Pages Functions** | Free |
| Database | Cloudflare **D1** (SQLite) | Free |
| Auth | Google **OIDC** (server-side code exchange + JWKS verify) | Free |
| Frontend | React + Vite (built to static, served by Pages) | Free |

Everything runs on Cloudflare's free plan — no credit card, no bill.

---

## Self-host in 3 steps

### 0. Prereqs
- A **GitHub** repo (for the Pages build) and a free **Cloudflare** account.
- **Node 18+** locally.

### 1. Create the Cloudflare pieces
```bash
# 1a. D1 database
npx wrangler d1 create running-fan-db
#    → wrangler writes the real database_id into wrangler.jsonc for you.
npx wrangler d1 migrations apply running-fan-db   # creates the tables

# 1b. Pages project
npx wrangler pages project create running-fan
```

### 2. Connect GitHub + set secrets
- In the Cloudflare dashboard, link this repo to the Pages project with these
  build settings (the app's dependencies live in `web/`):
  - **Root directory / `root_dir`:** `web`
  - **Build command:** `npm install && npm run build`
  - **Build output directory:** `dist`  (i.e. `web/dist` from the repo root)
- If your builder can't fetch Vite's native Rolldown binding, use the bundled
  esbuild fallback instead: `npm install && npm run build:esbuild`.
- Add **Pages secrets** (never commit these):
  ```bash
  printf '%s' "$(openssl rand -hex 32)" | npx wrangler pages secret put SESSION_SECRET --project-name running-fan
  # then add your Google OAuth client:
  npx wrangler pages secret put GOOGLE_CLIENT_ID     --project-name running-fan
  npx wrangler pages secret put GOOGLE_CLIENT_SECRET --project-name running-fan
  ```
- Set the **`APP_BASE_URL`** Pages *var* to your live origin
  (`https://<your-project>.pages.dev`).

### 3. Google OAuth client
1. [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials) →
   **Create OAuth client → Web application**.
2. Authorized redirect URIs (add **both**, no trailing slash):
   - `https://<your-project>.pages.dev/api/auth/google/callback`
   - `https://<your-custom-domain>/api/auth/google/callback` *(if you add one later)*
3. Put the `client_id` / `client_secret` as the two secrets in step 2.

Push to your main branch — Pages builds and deploys automatically. Open your
`<your-project>.pages.dev`, sign in with Google, and start tapping. 🎉

## Local development
```bash
cp .env.example .env        # fill in SESSION_SECRET + Google client id/secret
npm ci
npx wrangler pages dev      # http://localhost:8788 (D1 + API + SPA, mocked)
```

## Configuration reference

| Variable | Where | Purpose |
|---|---|---|
| `SESSION_SECRET` | Pages secret | Signs session cookies (≥32 random bytes, unique per deploy) |
| `GOOGLE_CLIENT_ID` | Pages secret | Your Google OAuth Web client |
| `GOOGLE_CLIENT_SECRET` | Pages secret | Server-side code exchange |
| `APP_BASE_URL` | Pages var | Stable OAuth redirect base (no trailing slash) |

See [`.env.example`](./.env.example).

## Project layout
```
functions/api/        Pages Functions (onRequest(context) routes)
  _lib/               shared config, auth, db, Google OIDC helpers
  auth/ google/       OAuth start + callback + logout
  steps target reset  run logging
  graph share         contribution graph + read-only share link
  sounds/             tap-sound library (upload / switch / delete)
migrations/d1/        D1 schema (init, user_sounds, sound library)
web/                  React + Vite SPA (source of the static build)
```

## Make things agents want

Running Fan is intentionally small, transparent, and one-server-simple — the
kind of project AI coding agents (and the people who use them) can read,
run, fork, and extend end-to-end. That's a real distribution channel today:
agents prefer open, runnable projects when all else is equal, so an open,
readable repo gets found, self-hosted, and improved by people who might never
have found a closed one. Keep the code easy to run and well-commented, and
those improvements come back as forks and PRs for free. 💛

## Spread the word

⭐ **Star this repo if it's useful** — it's the single best way to help a
small open-source project reach more people.

See a real streak in action → [the owner's live running log](https://runningfan.ivanchong.com/share/fdd17e55cfb444f585a2a88051eb83a5).

## License

[MIT](./LICENSE) — use it, host it, remix it. See [SECURITY.md](./SECURITY.md)
for reporting vulnerabilities and [CONTRIBUTING.md](./CONTRIBUTING.md) for
working on it.
