# Run Dayferry locally

Use the latest Node 22 release (at least 22.18) to match CI and Docker. With nvm, run
`nvm install` in the repository first. Run `npm ci` after switching Node versions to rebuild
the native SQLite module. The database is a local SQLite file.

```sh
npm ci
cp .env.example .env      # development sign-in on, no Google needed
npm run dev
```

Open http://localhost:5173 and choose **Sign in for development**. The web app reloads as you
edit it and the API restarts. Dayferry stores its local database under `data/` in the repository root.
For a fresh, separate database, set `DATABASE_PATH` to an unused absolute path
such as `/home/alex/dayferry.db` in the root `.env`. Keep your current path to
continue using existing data.

`npm run dev` starts two servers: Vite on 5173, which you open, and the API on 3000, to which
Vite passes every `/api` request. In development the API ignores `PORT`, so a tool that sets
`PORT` for the web server does not move the API onto the same port. To use another API port,
set `API_PORT` in the shell before `npm run dev` (not in `.env`); both servers follow it.

## Settings

The API reads `.env` at the repository root when it exists. Everything is optional locally:

| Variable | Default | Meaning |
| --- | --- | --- |
| `APP_ENV` | `local` | `local`, `test`, or `production` |
| `DATABASE_PATH` | SQLite file under `data/` ([default path](../apps/api/src/config.ts)), `:memory:` in tests | The SQLite file |
| `PORT`, `HOST` | `3000`, `0.0.0.0` | Where the API listens |
| `WEB_DIST` | none | The built web app to serve; the image sets it |
| `DEV_SIGN_IN` | `false` | Sign in without Google, as `ALLOWED_EMAIL` or `dev@localhost`. Refused in production |
| `ALLOWED_EMAIL` | none | The one Google address that may sign in |
| `PUBLIC_URL` | none | The address people open; Google sign-in needs it |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | none | Google sign-in |
| `SESSION_TTL_DAYS` | `90` | How long a session lasts; renewed while in use |
| `RATE_LIMIT_PER_MINUTE` | `120` | Requests a minute one address may make while not signed in; `0` turns it off |

## Google sign-in locally

Add `http://localhost:3000/api/auth/google/callback` to the OAuth client's authorized redirect
URIs, then set in `.env`:

```sh
PUBLIC_URL=http://localhost:3000
GOOGLE_CLIENT_ID=…
GOOGLE_CLIENT_SECRET=…
ALLOWED_EMAIL=you@example.com
```

and open the app through the API (`npm run build`, then `WEB_DIST=apps/web/dist` in `.env`, and
http://localhost:3000), since Google returns to `PUBLIC_URL`.

## Tests

```sh
npm run test                  # domain, web, and API (each API test gets an in-memory database)
npx playwright install chromium
npm run build && npm run test:e2e
```
