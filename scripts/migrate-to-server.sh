#!/usr/bin/env bash
set -euo pipefail

# Transfer local map-che Postgres database & uploads to an Ubuntu production server.
# Usage: ./scripts/migrate-to-server.sh user@your-ubuntu-server.com [/opt/map-che]

REMOTE="${1:?Usage: $0 user@host [remote_app_dir]}"
REMOTE_DIR="${2:-/opt/map-che}"
STAMP="$(date -u +%Y%m%d-%H%M%S)"
TMP_DIR="$(mktemp -d)"

cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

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
sudo mkdir -p /var/lib/mapche/uploads
sudo tar -xzf "/tmp/uploads-${STAMP}.tar.gz" -C /var/lib/mapche/
sudo chown -R 1001:1001 /var/lib/mapche/uploads
sudo chmod -R a+rX /var/lib/mapche/uploads
docker cp "/tmp/mapche-${STAMP}.dump" mapche-prod-pg:/tmp/restore.dump
docker exec mapche-prod-pg pg_restore -U "\${POSTGRES_USER:-mapche}" -d "\${POSTGRES_DB:-mapche}" --clean --if-exists /tmp/restore.dump
docker exec mapche-prod-pg rm -f /tmp/restore.dump
rm -f "/tmp/mapche-${STAMP}.dump" "/tmp/uploads-${STAMP}.tar.gz"
echo "Migration complete on ${REMOTE}."
EOF
