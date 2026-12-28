# Run Dayferry locally

Use the latest Node 22 release (at least 22.18) to match CI and Docker. With nvm, run
`nvm install` in the repository first. Run `npm ci` after switching Node versions to rebuild
the native SQLite module. The database is a local SQLite file.

```sh
npm ci
cp .env.example .env      # development sign-in on, no Google needed
npm run dev
```

Open http://localhost:5173 and choose **Sign in for development**. Vite updates the UI
when you edit web files. The API watcher restarts the server on backend changes.

Dayferry stores its local database under `data/` in the repository root.
For a fresh, separate database, set `DATABASE_PATH` to an unused absolute path
such as `/home/alex/dayferry.db` in the root `.env`. Keep your current path to
continue using existing data.

During development Vite listens on port 5173 and forwards `/api` requests to
the API on port 3000. In development the API ignores `PORT`, so a tool that sets
`PORT` for the web server does not move the API onto the same port. To use another API port,
set `API_PORT` in the shell before `npm run dev` (not in `.env`); both servers follow it.

## Settings

The API reads `.env` at the repository root. The table shows defaults before
applying the [development template](../.env.example). That template binds the
API to `127.0.0.1` and enables development sign-in. Without a sign-in method,
the server can start but you cannot open the board.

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
| `RATE_LIMIT_PER_MINUTE` | `120` | Per-IP budget per minute without a browser session, including agent requests. Starting sign-in costs 10 units. Set `0` to disable |

## Serve the built app

The Vite development server does not register the service worker. To test
offline reloads, stop the development servers and run these commands from the
repository root with the local `.env` in place.

```sh
npm run build
WEB_DIST="$PWD/apps/web/dist" npm run start -w apps/api
```

Open [localhost:3000](http://localhost:3000) and load the board online before
disconnecting. The API workspace resolves relative paths from `apps/api`.
The absolute path above works from the repository root in a POSIX shell.
The built app and Vite use different origins. Browser storage and pending
edits are separate, so sync your changes before switching ports.

## Google sign-in locally

Add `http://localhost:3000/api/auth/google/callback` to the OAuth client's authorized redirect
URIs. In the root `.env`, replace the development sign-in setting and add your
credentials. Keep `HOST=127.0.0.1`.

```dotenv
DEV_SIGN_IN=false
PUBLIC_URL=http://localhost:3000
GOOGLE_CLIENT_ID=…
GOOGLE_CLIENT_SECRET=…
ALLOWED_EMAIL=you@example.com
```

Restart the API as shown in [Serve the built app](#serve-the-built-app) and sign in
at `PUBLIC_URL`. Use the same hostname and port in the browser and OAuth client.

## Tests

```sh
npm run test                  # domain, web, and API (tests use disposable databases)
npx playwright install chromium
npm run build && npm run test:e2e
```
