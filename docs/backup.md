# Backups of Dayferry

The container stores the live SQLite database at `/data/my2do.db` for compatibility
with existing installations. The backup script writes a separate file named
`dayferry.db`. This guide uses Duplicati to send an encrypted copy to Cloudflare R2
every 12 hours. Adapt the paths if you already have a backup job.

## How a copy is made

Copying `my2do.db` while the app runs can give a file that does not open: SQLite keeps recent
changes in a second file, the write-ahead log, and folds them in later. So the copy is made with
SQLite's own online backup, from inside the running container, which is consistent whatever the
app is doing:

1. Before each Duplicati run, [`scripts/backup-dayferry.sh`](../scripts/backup-dayferry.sh) runs on the
   server as root.
2. It finds the Dayferry container and runs `apps/api/src/runBackup.ts` in it. That writes a copy to
   `/data/backup/dayferry.db.partial`, checks it with SQLite's `integrity_check`, and only then
   renames it to `/data/backup/dayferry.db`.
3. The script copies that file out to `/var/backups/dayferry/dayferry.db`, readable by root only.
4. Duplicati uploads `/var/backups/dayferry/`. If any step fails, the script exits with an error
   and, because Duplicati runs it as a *required* script, the backup fails rather than uploading
   an old copy.

Keep the passphrase and R2 credentials in a password manager outside the server.

## Setting it up on the server

1. Copy the script to the server and make it root's own:

   ```sh
   install -m 700 -o root -g root backup-dayferry.sh /usr/local/sbin/backup-dayferry.sh
   ```

2. Find the start of the container's name: in Dokploy, the application's **App Name** (for
   example `dayferry-a1b2c3`), or `docker ps --format '{{.Names}}' | grep dayferry`. If it is not just
   `dayferry`, set it at the top of the script (`SERVICE=`) or in the environment
   (`DAYFERRY_SERVICE`).
3. Run it once by hand: `/usr/local/sbin/backup-dayferry.sh`. It prints a line of JSON (with the
   number of to-dos) and then where it left the copy.
4. Give Dayferry its own Duplicati job.
   - **Source** — `/var/backups/dayferry/`.
   - **Destination** — a dedicated prefix such as `dayferry/` in a private R2 bucket.
     Choose **S3 Compatible** storage and set `s3-client=minio`.
   - **Encryption:** AES-256, with a passphrase kept in the password manager.
   - **Schedule:** every 12 hours.
   - **Advanced options:** `run-script-before-required=/usr/local/sbin/backup-dayferry.sh`, and the
     retention policy `1W:1D,4W:1W,12M:1M`.
5. Run the job once from Duplicati and check that it succeeds.

## Restoring

1. In Duplicati: **Restore**, the Dayferry job, a version, and restore `dayferry.db` to a folder on the
   server, for example `/root/restore/`.
2. Check the copy with the app's own image, which needs nothing else installed:

   ```sh
   docker run --rm -v /root/restore:/restore --entrypoint node dayferry:local \
     node_modules/.bin/tsx apps/api/src/runBackup.ts --check /restore/dayferry.db
   ```

   It prints the number of to-dos, lists and repeating to-dos in the copy, or says why it is
   damaged.
3. In Dokploy, **Stop** the application, so nothing writes while the file is replaced.
4. Preserve a snapshot of the stopped volume and confirm its actual name.
   The example assumes `dayferry-data` and the default live database path.
   Replace the database and remove its old journal files.

   ```sh
   docker run --rm -v dayferry-data:/data -v /root/restore:/restore --entrypoint sh \
     dayferry:local \
     -c 'rm -f /data/my2do.db-wal /data/my2do.db-shm && cp /restore/dayferry.db /data/my2do.db'
   ```

5. **Start** the application. The restored file belongs to root; the container gives it to the
   user the app runs as when it starts. Before reopening external access, check
   **Account → AI agents**. A full restore can reactivate tokens revoked after the
   backup was made. Revoke those tokens again and check a few days of tasks.

Without the server, Duplicati on any computer restores from R2 with the passphrase and the R2 key
(**Restore → Direct restore from backup files**), and the copy runs locally with
`DATABASE_PATH=<the file> npm run dev`.

## A test restore

Restore to `/root/restore/` as in steps 1 and 2 above, without stopping anything, and compare the
counts it prints with the app. Repeat it every quarter and after changing the job.

## Your own copy

**Account → Sync and import → Download current backup** saves everything as one JSON file: to-dos with their notes,
lists, repeating to-dos and preferences (`GET /api/export`). **Account → Sync and import**
can add missing records from this file. JSON exports omit sessions, agent tokens and
agent activity. A complete database restore uses the SQLite backup.
