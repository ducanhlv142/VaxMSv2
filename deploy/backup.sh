#!/bin/sh
# Dumps the database to $BACKUP_DIR as a gzip file, checks it, deletes old ones.
#   backup.sh          one backup now
#   backup.sh --loop   one backup every BACKUP_INTERVAL_HOURS (the compose "backup" service)
set -eu

: "${DB_HOST:=db}" "${DB_USER:=vaxms}" "${DB_NAME:=vaxms}" "${DB_PASSWORD:?DB_PASSWORD is required}"
: "${BACKUP_DIR:=/backups}" "${BACKUP_KEEP_DAYS:=14}" "${BACKUP_INTERVAL_HOURS:=24}"

once() {
  mkdir -p "$BACKUP_DIR"
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  final="$BACKUP_DIR/$DB_NAME-$stamp.sql.gz"
  tmp="$final.part"
  # The password goes through the environment, not the command line (not visible in `ps`).
  MYSQL_PWD="$DB_PASSWORD" mysqldump -h "$DB_HOST" -u "$DB_USER" \
    --single-transaction --quick --routines --triggers --events --no-tablespaces \
    --set-gtid-purged=OFF --default-character-set=utf8mb4 "$DB_NAME" | gzip -6 > "$tmp"
  gzip -t "$tmp"
  # A dump that was cut off has no completion trailer.
  gzip -dc "$tmp" | tail -n 1 | grep -q "Dump completed" || { echo "backup: incomplete dump" >&2; rm -f "$tmp"; exit 1; }
  mv "$tmp" "$final"
  echo "backup: $(date -u +%FT%TZ) wrote $final ($(du -h "$final" | cut -f1))"
  find "$BACKUP_DIR" -name "$DB_NAME-*.sql.gz" -type f -mtime +"$BACKUP_KEEP_DAYS" -print -delete | sed 's/^/backup: removed /'
  find "$BACKUP_DIR" -name '*.part' -type f -mmin +120 -delete
}

if [ "${1:-}" = "--loop" ]; then
  sleep 60 # let the database come up
  while :; do
    once || echo "backup: FAILED at $(date -u +%FT%TZ)" >&2
    sleep $((BACKUP_INTERVAL_HOURS * 3600))
  done
else
  once
fi
