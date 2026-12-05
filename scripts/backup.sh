#!/usr/bin/env bash
set -euo pipefail
umask 077

# Daily backup script for Ubuntu server (cron 03:30 UTC):
# 30 3 * * * /opt/map-che/scripts/backup.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="${APP_DIR:-$(cd "${SCRIPT_DIR}/.." && pwd)}"

if [ -f "${APP_DIR}/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  source "${APP_DIR}/.env"
  set +a
fi

BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/mapche}"
STAMP="$(date -u +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP_ROOT"
chmod 700 "$BACKUP_ROOT"

docker exec mapche-prod-pg pg_dump -U "${POSTGRES_USER:-mapche}" -Fc "${POSTGRES_DB:-mapche}" > "${BACKUP_ROOT}/db-${STAMP}.dump"
tar -czf "${BACKUP_ROOT}/uploads-${STAMP}.tar.gz" -C /var/lib/mapche uploads

# Retain 14 days
find "$BACKUP_ROOT" -type f -mtime +14 -delete
echo "Backup complete: ${STAMP}"
