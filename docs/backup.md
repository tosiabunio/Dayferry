# Back up and restore Dayferry

Use a SQLite backup to restore board data, image attachments, thumbnails,
sessions and agent access. Images are stored in the database on the same volume.
Budget for larger database files and backup copies as you add pictures.
Keep the deployment configuration and OAuth credentials separately.
To add missing records from another installation, use [JSON import and export](guide.md#sync-and-import).
JSON exports leave out sessions, agent tokens, agent activity and list shares.
SQLite backups include the shared link digests. Restoring an old snapshot can
reactivate an unexpired link that you revoked after taking the snapshot.
Keep `LIST_SHARING=false` during recovery and review links before enabling it.

The examples below use the [Compose installation](deployment.md). Run them
from `Dayferry/deploy` on a Linux host with Docker access. For managed hosting,
run the same backup tool inside the app container and use your provider's file
transfer and volume controls.

## Take a consistent snapshot

SQLite can keep recent writes in a separate journal. Copying just the live file
can lose those changes. The [backup script](../scripts/backup-dayferry.sh) uses
SQLite's online backup API while Dayferry runs, checks the result and copies it
out of the container.

```sh
umask 077
export DAYFERRY_BACKUP_DIR="$HOME/dayferry-backups"
export DAYFERRY_SERVICE='dayferry$'
sh ../scripts/backup-dayferry.sh
```

The script selects one running container. The final `$` matches the end of its
name, so a similarly named proxy cannot be selected. Adjust the name for your
installation. Record the reported counts of tasks, lists and repeating rules.

The next run replaces `$HOME/dayferry-backups/dayferry.db`. Keep dated,
encrypted copies on separate storage. For example, schedule the script every
12 hours with your preferred scheduler and upload the file only on success.
Set both variables in the scheduled job, use an absolute path to the script,
and configure failure alerts. Store recovery credentials separately.

If your host only offers a container console, run this from `/app` as the
application user and download `/data/backup/dayferry.db` through the host's
private file manager after the command succeeds.

```sh
node_modules/.bin/tsx apps/api/src/runBackup.ts /data/backup/dayferry.db
```

## Test a restore

Retrieve a snapshot from storage. In the example, `snapshot` points at the
latest local copy. Check the file using the image built during installation.

```sh
snapshot="$HOME/dayferry-backups/dayferry.db"
docker run --rm --network none --entrypoint node \
  --mount "type=bind,src=$snapshot,dst=/snapshot.db,readonly" \
  dayferry:local node_modules/.bin/tsx apps/api/src/runBackup.ts --check /snapshot.db
```

Compare the counts with the original report. Stop if the check fails. For a
trial restore, choose a **new** volume name. The command below refuses to write
to a nonempty volume. It leaves the running instance untouched.

```sh
DAYFERRY_VOLUME=dayferry-restored docker compose run --rm --no-deps \
  -v "$snapshot:/snapshot.db:ro" --entrypoint sh app \
  -ec 'test -z "$(ls -A /data)" && cp /snapshot.db /data/dayferry.db'
```

For a drill, stop here. Retain the protected test volume only as long as needed.
Repeat the drill after changing your backup process.

## Switch to the restored data

1. Restrict access to the site to your own device at the firewall or hosting
   provider. Stop writes and save a final backup of the current state if possible.
   Changes after the selected snapshot will be absent from the restored instance.
2. Run `docker compose stop app`. Record the original `DAYFERRY_VOLUME` value
   and set it to `dayferry-restored` in `deploy/.env`. A shell variable can
   override the file, so clear any exported `DAYFERRY_VOLUME` first.
3. Run `docker compose up -d --no-deps app`. Verify `/api/health`, sign in and
   check a few tasks, lists and recurring dates. A full restore brings back
   sessions and agent tokens from the snapshot. Review **Account → AI agents**
   and revoke any tokens that should no longer work before reopening access.
4. Keep the original volume until you have verified the restored data. To switch
   back, stop the app, restore the previous volume setting and repeat step 3.
   Resume scheduled backups once you have chosen the data to keep.
