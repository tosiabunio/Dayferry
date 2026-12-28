#!/bin/sh
# Starts Dayferry as the unprivileged user `node`.
#
# The container starts as root for one thing only: the database lives on a volume, and a volume
# made by hand or filled by a restore from backup may hold files that belong to root, which
# `node` could not write. Whatever in it is not `node`'s is given to `node`, and root is then
# given up for good.
#
# Started as another user already (`docker run --user`), there is nothing to give up and nothing
# it could change: the volume must be writable by that user.
set -e

if [ "$(id -u)" = "0" ]; then
  data_dir="$(dirname "${DATABASE_PATH:-/data/my2do.db}")"
  case "$data_dir" in
    /*)
      mkdir -p "$data_dir"
      find "$data_dir" ! -user node -exec chown node:node {} +
      ;;
  esac
  exec su-exec node "$@"
fi

exec "$@"
