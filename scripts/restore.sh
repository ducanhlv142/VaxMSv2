#!/bin/sh
# Restores a backup made by deploy/backup.sh into the running compose stack.
#   ./scripts/restore.sh backups/vaxms-20261210T010000Z.sql.gz
# The API is stopped during the restore so nothing writes in between.
set -eu
cd "$(dirname "$0")/.."

file=${1:?usage: scripts/restore.sh <backup.sql.gz>}
[ -f "$file" ] || { echo "No such file: $file" >&2; exit 1; }
gzip -t "$file"

printf 'This REPLACES all data in database "vaxms" with %s.\nType RESTORE to continue: ' "$file"
read -r answer
[ "$answer" = "RESTORE" ] || { echo "Cancelled."; exit 1; }

echo "Taking a safety backup of the current data first…"
docker compose exec -T backup /usr/local/bin/backup.sh

docker compose stop api
trap 'docker compose start api' EXIT
gzip -dc "$file" | docker compose exec -T db sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" mysql -u vaxms vaxms'
echo "Restored $file."
