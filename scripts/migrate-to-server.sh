#!/usr/bin/env bash
set -euo pipefail
umask 077

# Transfer local map-che Postgres database & uploads to an Ubuntu production server.
# Usage: ./scripts/migrate-to-server.sh user@your-ubuntu-server.com [/opt/map-che]
# Set FORCE=1 to skip interactive confirmation before overwriting the remote DB.

REMOTE="${1:?Usage: $0 user@host [remote_app_dir]}"
REMOTE_DIR="${2:-/opt/map-che}"
STAMP="$(date -u +%Y%m%d-%H%M%S)"
TMP_DIR="$(mktemp -d)"

cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

if [ "${FORCE:-0}" != "1" ]; then
  read -r -p "This will overwrite the production database on ${REMOTE}. Type 'yes' to continue: " confirm
  if [ "$confirm" != "yes" ]; then
    echo "Aborted."
    exit 1
  fi
fi

echo "[1/4] Dumping local dev Postgres database..."
docker exec mapche-dev-pg pg_dump -U "${POSTGRES_USER:-mapche}" -Fc "${POSTGRES_DB:-mapche}" > "$TMP_DIR/mapche-${STAMP}.dump"

echo "[2/4] Archiving local uploads..."
if [ -d "./data/uploads" ]; then
  tar -czf "$TMP_DIR/uploads-${STAMP}.tar.gz" -C "./data" uploads
else
  mkdir -p "$TMP_DIR/empty_uploads/uploads"
  tar -czf "$TMP_DIR/uploads-${STAMP}.tar.gz" -C "$TMP_DIR/empty_uploads" uploads
fi

echo "[3/4] Transferring bundle to ${REMOTE}:${REMOTE_DIR}/..."
scp "$TMP_DIR/mapche-${STAMP}.dump" "$TMP_DIR/uploads-${STAMP}.tar.gz" "${REMOTE}:/tmp/"

echo "[4/4] Restoring on Ubuntu server..."
ssh "$REMOTE" bash -s <<EOF
set -euo pipefail
umask 077

remote_cleanup() {
  docker exec mapche-prod-pg rm -f /tmp/restore.dump >/dev/null 2>&1 || true
  rm -f "/tmp/mapche-${STAMP}.dump" "/tmp/uploads-${STAMP}.tar.gz"
}
trap remote_cleanup EXIT

if [ -f "${REMOTE_DIR}/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  source "${REMOTE_DIR}/.env"
  set +a
fi

sudo mkdir -p /var/lib/mapche/uploads /var/backups/mapche
sudo chmod 700 /var/backups/mapche
sudo docker exec mapche-prod-pg pg_dump -U "\${POSTGRES_USER:-mapche}" -Fc "\${POSTGRES_DB:-mapche}" > "/var/backups/mapche/pre-migrate-${STAMP}.dump"

sudo tar -xzf "/tmp/uploads-${STAMP}.tar.gz" -C /var/lib/mapche/
sudo chown -R 1001:1001 /var/lib/mapche/uploads
sudo chmod -R u+rwX,go-rwx /var/lib/mapche/uploads
docker cp "/tmp/mapche-${STAMP}.dump" mapche-prod-pg:/tmp/restore.dump
docker exec mapche-prod-pg pg_restore -U "\${POSTGRES_USER:-mapche}" -d "\${POSTGRES_DB:-mapche}" --clean --if-exists /tmp/restore.dump
echo "Migration complete on ${REMOTE} (pre-migration backup: /var/backups/mapche/pre-migrate-${STAMP}.dump)."
EOF
