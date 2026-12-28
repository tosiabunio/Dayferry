# Self-hosting Dayferry

Dayferry serves the web app and API from one container on port 3000.
Run a single replica with a persistent writable volume mounted at `/data`.
Use a dedicated HTTPS origin. The examples below use `planner.example.com`.

## Build and configure

1. Build the image from the repository root with `docker build -t dayferry:local .`.
2. Point your DNS record at your reverse proxy. Configure HTTPS and forward requests
   to port 3000. Allow long-lived connections for server-sent events.
3. Create a Google OAuth web client and authorize the exact redirect URI
   `https://planner.example.com/api/auth/google/callback` for your origin.
4. Save the settings below in your deployment platform's secret store or an
   owner-readable file outside the repository. Replace the sample values.

```dotenv
APP_ENV=production
DEV_SIGN_IN=false
PUBLIC_URL=https://planner.example.com
ALLOWED_EMAIL=owner@example.com
GOOGLE_CLIENT_ID=replace-me
GOOGLE_CLIENT_SECRET=replace-me
```

The example below assumes a reverse proxy running on the same host.

```sh
docker volume create dayferry-data
docker run -d --name dayferry --restart unless-stopped \
  --env-file /etc/dayferry/production.env \
  -p 127.0.0.1:3000:3000 -v dayferry-data:/data dayferry:local
```

With Dokploy, choose a Docker image, attach the volume, set the same environment
variables and configure the domain with HTTPS on container port 3000.

## Verify and upgrade

Check `/api/health` for `ok` and the schema version. Verify Google sign-in with
the allowed address, then confirm a private window cannot access `/api/export`.
Configure [database backups](backup.md) and test a restore before upgrading.

Existing My2do installations should keep their original volume, database path
(default `/data/my2do.db`) and origin. This preserves existing sessions and access
to pending offline changes. Sync all devices before changing the origin. Keep the
existing backup job until you have tested its replacement.

## Identify a build

Open **Account** to see the installed client version. The CI workflow uses its
GitHub Actions run number for the last part, so run 42 produces `1.0.042`.
Pull requests also consume numbers, and retries keep the original number.
Local builds default to `1.0.000`. To supply a number for a custom image, use
`docker build --build-arg VITE_BUILD_NUMBER=42 -t dayferry .`.

## Optional publishing

GitHub Actions runs checks and a Docker smoke test on pull requests and pushes to
`main`. Set the repository variable `PUBLISH_IMAGE=true` to publish a commit tag
to `ghcr.io/<owner>/dayferry` on a push to main. The workflow promotes it to
`latest` only after all checks pass. Use the commit tag for reproducible deployments.

SSH rollout additionally requires `AUTO_DEPLOY=true` and the Actions secrets
`DEPLOY_HOST`, `DEPLOY_HOST_KEY` (the pinned server public key) and `DEPLOY_SSH_KEY`.
Use a dedicated deploy account with a forced command restricted to this application.
Keep both variables unset for local builds and manual deployments.
