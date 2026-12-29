# Self-host Dayferry

Dayferry is a personal planner for one Google account. The app serves the web
interface and API from one container and stores tasks in SQLite. You control the
domain, Google OAuth client, storage and backups.

- **A server with Docker** — follow the steps below. The supplied [Compose file](../deploy/compose.yaml)
  builds Dayferry from source and runs Caddy for HTTPS.
- **A hosting provider with its own HTTPS endpoint** — follow steps 1 and 2, then
  [configure the app container](#use-an-existing-proxy-or-container-host).
- **Trying it on your computer** — use [local development](running-locally.md)
  without a domain or Google credentials.

## 1. Choose an address

For the Compose setup, use a Linux server with Git, [Docker Compose](https://docs.docker.com/compose/install/)
and persistent disk space. Choose a dedicated hostname such as `planner.example.com`.
Replace that hostname throughout this guide. Dayferry runs at the root of its own domain or subdomain.

Point an A record at your server's public IPv4 address. Add an AAAA record only
if the server also accepts IPv6 traffic. If your provider gives you a hostname,
follow its custom domain instructions, typically a CNAME for a subdomain.

For [Caddy's automatic HTTPS](https://caddyserver.com/docs/automatic-https),
allow incoming TCP connections on ports 80 and 443 and make sure both ports are
free. Only Caddy needs public ports. The app listens internally on port 3000.

## 2. Configure Google sign-in

In your own [Google Cloud project](https://console.cloud.google.com/), configure
the OAuth consent screen and create a **Web application** OAuth client.
If the app is in testing, add the Google account you intend to use as a test user.

Register this [authorized redirect URI](https://developers.google.com/identity/protocols/oauth2/web-server)
with your chosen hostname. The scheme, hostname and path must match exactly.

```text
https://planner.example.com/api/auth/google/callback
```

Save the client ID and secret for the next step. Set `ALLOWED_EMAIL` to the
Google account's email address. Dayferry admits only that account.

## 3. Configure the server

Run these commands on your server for a **new installation**.

```sh
git clone https://github.com/tosiabunio/Dayferry.git
cd Dayferry/deploy
umask 077
cp .env.example .env
chmod 600 .env
```

Open `.env` in the current directory (`Dayferry/deploy`) in your editor. Replace the sample values and fill in the
credentials. The root-level development template is for local testing only.
[Compose reads shell variables first](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/), so clear conflicting exports.

```dotenv
PUBLIC_URL=https://planner.example.com
ALLOWED_EMAIL=owner@example.com
GOOGLE_CLIENT_ID=your-client-id
GOOGLE_CLIENT_SECRET=your-client-secret
DAYFERRY_VOLUME=dayferry-data
```

Keep this file private. The [Compose configuration](../deploy/compose.yaml)
sets production mode, disables development sign-in and stores SQLite at
`/data/dayferry.db` on the named volume. Use one app replica per database.

**Existing installation?** Check the current volume, `DATABASE_PATH` and
`PUBLIC_URL` first. Preserve all three. If your database has a different filename,
adjust the Compose path before starting. An empty board after moving hosts can
mean the app opened a new file. Check the mount and path before adding tasks.

## 4. Start and verify

Run all Compose commands from `Dayferry/deploy`. Use `--quiet` to validate the
configuration without displaying credentials.

```sh
docker compose config --quiet
docker compose up -d --build
docker compose ps
curl -fsS https://planner.example.com/api/health
curl -sS -o /dev/null -w '%{http_code}\n' https://planner.example.com/api/export
```

Allow time for the first build and certificate issuance. Retry the checks once
`docker compose ps` shows the app as healthy. The health endpoint
should return `"ok":true` and a schema version. The unauthenticated export
request should return **401**. Open the site, sign in, create a task and
confirm it survives a page reload and `docker compose restart app`.

Set up [backups and a test restore](backup.md) before relying on the instance.

## Use an existing proxy or container host

Build the repository's [Dockerfile](../Dockerfile) with the repository root as the
build context. For a provider that accepts images, build and push the image to
a registry you control. No GitHub Actions configuration is required.

1. Set `PUBLIC_URL`, `ALLOWED_EMAIL`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`
   using the host’s environment and secret settings.
2. Set `APP_ENV=production`, `DEV_SIGN_IN=false` and `DATABASE_PATH=/data/dayferry.db`.
   Attach a persistent writable volume at `/data`. Run one replica and stop the
   previous replica before starting a replacement.
3. Route HTTPS for the entire hostname to HTTP port 3000 on the app's private
   network. Preserve the host and allow long-lived, unbuffered responses on
   `/api/events` for live updates. Configure `/api/health` as the health check.
4. Perform the checks in step 4 using the provider's restart controls.

If you already run a proxy directly on the same server, add a loopback port
mapping under `services.app` in the Compose file and start only the app.

```yaml
ports:
  - "127.0.0.1:3000:3000"
```

```sh
docker compose up -d --build app
```

Forward the hostname to `http://127.0.0.1:3000`. Use `docker compose up -d --build app` instead of the full-stack command on
every upgrade so the bundled proxy stays off.

## Upgrade

Sync pending edits on all devices. [Back up the database](backup.md), keep a
separate copy and record the current commit with `git rev-parse HEAD`. Review
changes to the Compose file and environment template before restarting.

```sh
git pull --ff-only
docker compose config --quiet
docker compose up -d --build
docker compose ps
```

Dayferry applies database migrations at startup. Repeat the checks in step 4.
Keep the data volume and certificate storage across upgrades. Avoid
`docker compose down -v`, which removes volumes. If you need to roll back a
schema change, use the previous code with its matching pre-upgrade backup.

**Version** — Open **Account** to check the client build. Local builds show
`1.2.000` by default. CI builds use the workflow run number, for example
`1.2.042` for run 42. Record the Git commit to identify a local build precisely.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| HTTPS fails | Check DNS, IPv6, the firewall and `docker compose logs --tail=50 proxy`. |
| Google reports `redirect_uri_mismatch` | Compare the registered URI with `PUBLIC_URL` plus `/api/auth/google/callback`. |
| Sign-in is refused | Check the selected Google account, test users and `ALLOWED_EMAIL`. |
| App restarts repeatedly | Check `docker compose logs --tail=50 app`, the OAuth settings and write access to `/data`. |
| Changes appear only after refreshing | Check proxy buffering and timeouts on `/api/events`. |

## Optional integrations

See [Integrations](integrations.md) for the SMTP, incoming gateway and
calendar settings. Leave them unset to keep all three services off.
Quick capture and holiday calendars work without any external services.

## Optional list sharing

Public links are disabled by default in production. To allow the owner to share
individual undated lists, set `LIST_SHARING=true` in the container environment
(or in `deploy/.env` for Compose) and recreate the app. Local and test instances
enable sharing by default. Set `LIST_SHARING=false` to block new links and
public reads. Existing links can work again when re-enabled unless they have
expired or been revoked.

Serve `/share` through the same frontend as the board. The token is in the
URL fragment. The viewer sends it in the body of `POST /api/shared`. Keep
request bodies out of logs and exclude API responses from proxy caches.
Review active links after restoring a database snapshot.
