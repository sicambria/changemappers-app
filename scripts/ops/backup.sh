#!/usr/bin/env bash

# @description Cron-compatible script to create database backups.
# @usage ./scripts/ops/backup.sh

# ─────────────────────────────────────────────────────────────────────────────
# Changemappers — Database Backup Script
#
# Usage:
#   ./scripts/ops/backup.sh
#
# Required environment variables (set in /etc/environment or cron env):
#   BACKUP_DATABASE_URL or DATABASE_URL  PostgreSQL connection string
#
# Optional:
#   S3_BACKUP_BUCKET  S3 bucket name, e.g. changemappers-backups
#   AWS_REGION        AWS region, e.g. eu-central-1
#   BACKUP_DIR        Local temp dir (default: /tmp/changemappers-backups)
#   RETAIN_DAYS       Days of local + S3 backups to keep (default: 30)
#   BACKUP_PUBLIC_KEY Age public key for client-side encryption
#   ALLOW_PLAINTEXT_BACKUPS=1 Explicit opt-in for local/plaintext backups when no age key is configured
#   SENTRY_HOOK_URL   Sentry / webhook URL for backup failure alerts
#   SENTRY_BACKUP_CRON_CHECKIN_URL Sentry cron check-in URL for success/failure
#
# Cron example (daily at 02:00 UTC):
#   0 2 * * * postgres /opt/changemappers/scripts/ops/backup.sh >> /var/log/changemappers-backup.log 2>&1
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

# ── Config ────────────────────────────────────────────────────────────────────
BACKUP_DIR="${BACKUP_DIR:-/tmp/changemappers-backups}"
RETAIN_DAYS="${RETAIN_DAYS:-30}"
DATE=$(date -u +%Y%m%d_%H%M%S)
BACKUP_FILE="${BACKUP_DIR}/changemappers_${DATE}.dump"
FINAL_FILE="${BACKUP_FILE}"
DUMP_DATABASE_URL="${BACKUP_DATABASE_URL:-${DATABASE_URL:-}}"

# ── Validate required vars ────────────────────────────────────────────────────
if [[ -z "${DUMP_DATABASE_URL:-}" ]]; then
  echo "[backup] ERROR: BACKUP_DATABASE_URL or DATABASE_URL is not set" >&2
  exit 1
fi

if [[ -z "${BACKUP_PUBLIC_KEY:-}" && "${ALLOW_PLAINTEXT_BACKUPS:-}" != "1" ]]; then
  echo "[backup] ERROR: BACKUP_PUBLIC_KEY is not set. Set BACKUP_PUBLIC_KEY for encrypted backups or ALLOW_PLAINTEXT_BACKUPS=1 for an explicit local/plaintext backup." >&2
  exit 1
fi

# ── Helpers ───────────────────────────────────────────────────────────────────
send_alert() {
  local message="$1"
  echo "[backup] ALERT: ${message}" >&2
  if [[ -n "${SENTRY_HOOK_URL:-}" ]]; then
    curl -sf -X POST "${SENTRY_HOOK_URL}" \
      -H "Content-Type: application/json" \
      -d "{\"message\": \"${message}\"}" || true
  fi
}

send_checkin() {
  local status="$1"
  if [[ -n "${SENTRY_BACKUP_CRON_CHECKIN_URL:-}" ]]; then
    curl -fsS "${SENTRY_BACKUP_CRON_CHECKIN_URL}?status=${status}" >/dev/null || true
  fi
}

fail_backup() {
  local message="$1"
  send_alert "${message}"
  send_checkin "error"
  exit 1
}

trap 'fail_backup "backup script failed on $(hostname) at ${DATE}"' ERR

# ── Create local dir ──────────────────────────────────────────────────────────
mkdir -p "${BACKUP_DIR}"

# ── Dump ──────────────────────────────────────────────────────────────────────
echo "[backup] Starting dump → ${BACKUP_FILE}"
if ! pg_dump --format=custom --compress=6 --file="${BACKUP_FILE}" "${DUMP_DATABASE_URL}"; then
  rm -f "${BACKUP_FILE}"
  fail_backup "pg_dump failed on $(hostname) at ${DATE}"
fi

DUMP_SIZE=$(du -sh "${BACKUP_FILE}" | cut -f1)
echo "[backup] Dump complete: ${DUMP_SIZE}"

# ── Encryption (required unless plaintext was explicitly allowed) ─────────────
if [[ -n "${BACKUP_PUBLIC_KEY:-}" ]]; then
  ENCRYPTED_FILE="${BACKUP_FILE}.age"
  echo "[backup] Encrypting dump with age → ${ENCRYPTED_FILE}"
  if ! age -e -r "${BACKUP_PUBLIC_KEY}" -o "${ENCRYPTED_FILE}" "${BACKUP_FILE}"; then
    # A half-written file would count as a fresh backup for the freshness alert and the uploader.
    # The plaintext dump goes too: it holds personal data and would stay until the retention prune.
    rm -f "${ENCRYPTED_FILE}" "${BACKUP_FILE}"
    fail_backup "Encryption failed for ${BACKUP_FILE}"
  fi
  FINAL_FILE="${ENCRYPTED_FILE}"
  echo "[backup] Encryption complete: $(du -sh "${FINAL_FILE}" | cut -f1)"
  rm -f "${BACKUP_FILE}"
  echo "[backup] Removed plaintext dump after successful age encryption."
fi

# ── Upload to S3 (Optional) ───────────────────────────────────────────────────
if [ -n "${S3_BACKUP_BUCKET:-}" ]; then
  S3_KEY="daily/$(basename "${FINAL_FILE}")"
  S3_URI="s3://${S3_BACKUP_BUCKET}/${S3_KEY}"
  LATEST_URI="s3://${S3_BACKUP_BUCKET}/daily/latest$( [[ "${FINAL_FILE}" == *.age ]] && echo ".age" || echo ".dump" )"

  echo "[backup] Uploading to ${S3_URI}"
  if ! aws s3 cp "${FINAL_FILE}" "${S3_URI}" \
        --region "${AWS_REGION:-eu-central-1}" \
        --server-side-encryption AES256; then
    send_alert "S3 upload failed for ${FINAL_FILE}"
    # exit 1  # Optional: Don't fail the whole script if S3 fails but local is OK
  fi

  # Update the 'latest' pointer
  aws s3 cp "${S3_URI}" "${LATEST_URI}" \
    --region "${AWS_REGION:-eu-central-1}" \
    --server-side-encryption AES256 || true
else
  echo "[backup] S3_BACKUP_BUCKET not set. Skipping S3 upload. Backup remains local."
fi

if [ -n "${S3_BACKUP_BUCKET:-}" ]; then
  echo "[backup] S3 upload step complete."
fi

# ── Prune local backups ───────────────────────────────────────────────────────
find "${BACKUP_DIR}" \( -name "*.dump" -o -name "*.age" \) -mtime "+${RETAIN_DAYS}" -delete
echo "[backup] Pruned local backups older than ${RETAIN_DAYS} days."

# ── Prune S3 backups ──────────────────────────────────────────────────────────
if [ -n "${S3_BACKUP_BUCKET:-}" ]; then
  # RECOMMENDATION: Use native S3 Lifecycle Policies for production retention.
  # Manual pruning via AWS CLI is sequential and less robust than native rules.
  CUTOFF=$(date -u -d "${RETAIN_DAYS} days ago" +%Y-%m-%d 2>/dev/null \
           || date -u -v-"${RETAIN_DAYS}"d +%Y-%m-%d)  # macOS fallback

  aws s3 ls "s3://${S3_BACKUP_BUCKET}/daily/" \
    --region "${AWS_REGION:-eu-central-1}" \
    | awk -v cutoff="${CUTOFF}" '$1 < cutoff {print $4}' \
    | grep -v '^latest' \
    | while read -r key; do
        echo "[backup] Pruning s3://${S3_BACKUP_BUCKET}/daily/${key}"
        aws s3 rm "s3://${S3_BACKUP_BUCKET}/daily/${key}" \
          --region "${AWS_REGION:-eu-central-1}" || true
      done
else
  echo "[backup] S3_BACKUP_BUCKET not set. Skipping S3 pruning."
fi

echo "[backup] Done. Backup: $(basename "${FINAL_FILE}") ($(du -sh "${FINAL_FILE}" | cut -f1))"
send_checkin "ok"
