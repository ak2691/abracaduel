#!/usr/bin/env sh
# Nightly database backup (deploy/README.md, step 8): a compressed dump in ~/asl/backups (the last 14 kept),
# copied to S3 when BACKUP_BUCKET is set in .env. Restore: see the README.
set -eu
# cron starts with a short PATH, and the aws command is a snap.
PATH="$PATH:/usr/local/bin:/snap/bin"
export PATH
cd "$(dirname "$0")"
. ./.env
mkdir -p backups
file="backups/aslwizard-$(date -u +%Y%m%d-%H%M).sql.gz"
# Dumped to a temp file first, so a failed dump never becomes a backup or pushes out an older good one.
tmp="$file.part"
trap 'rm -f "$tmp" "$tmp.gz"' EXIT
if ! docker compose exec -T db pg_dump -U aslwizard --no-owner aslwizard > "$tmp" || [ ! -s "$tmp" ]; then
  echo "backup failed: the database dump didn't finish" >&2
  exit 1
fi
gzip "$tmp"
mv "$tmp.gz" "$file"
ls -1t backups/aslwizard-*.sql.gz | tail -n +15 | xargs -r rm --
if [ -n "${BACKUP_BUCKET:-}" ]; then
  if ! aws s3 cp "$file" "s3://$BACKUP_BUCKET/db/" --only-show-errors; then
    echo "backup saved here, but the copy to S3 failed: $file" >&2
    exit 1
  fi
fi
echo "backup ok: $file"
