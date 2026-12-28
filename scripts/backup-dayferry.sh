#!/bin/sh
# Takes a consistent copy of Dayferry's database and leaves it where Duplicati uploads it from.
#
# Runs on the server, as root, before each backup: Duplicati's option
# --run-script-before-required points at this file, so when it fails the backup fails too,
# rather than uploading an old copy. Setup and restore: docs/backup.md.
#
# The copy is made inside the running container with SQLite's online backup, which is safe while
# the app writes; copying the database file itself is not.
set -eu

# The start of the container's name: the Dokploy application's "App Name".
SERVICE="${DAYFERRY_SERVICE:-${MY2DO_SERVICE:-dayferry}}"
# Where the copy is left for Duplicati; only root can read it.
OUT_DIR="${DAYFERRY_BACKUP_DIR:-${MY2DO_BACKUP_DIR:-/var/backups/dayferry}}"

containers="$(docker ps --quiet --filter "name=^${SERVICE}")"
count="$(printf '%s\n' "$containers" | grep -c . || true)"
if [ "$count" != 1 ]; then
  echo "backup-dayferry: expected one running container whose name starts with ${SERVICE}, found ${count}" >&2
  exit 1
fi

# Inside the container: a checked copy on the data volume, replacing the last one only when whole.
docker exec --user node --workdir /app "$containers" \
  node_modules/.bin/tsx apps/api/src/runBackup.ts /data/backup/dayferry.db

umask 077
mkdir -p "$OUT_DIR"
docker cp "$containers:/data/backup/dayferry.db" "$OUT_DIR/dayferry.db.partial"
chmod 600 "$OUT_DIR/dayferry.db.partial"
mv "$OUT_DIR/dayferry.db.partial" "$OUT_DIR/dayferry.db"
echo "backup-dayferry: $(wc -c < "$OUT_DIR/dayferry.db") bytes in $OUT_DIR/dayferry.db"
