#!/usr/bin/env sh

# @description Calls app-side weekly invite slot granting and expiry maintenance.
# @usage ./scripts/ops/run-invite-maintenance-cron.sh

set -eu

BASE_URL="${APP_CRON_BASE_URL:-http://host.docker.internal:3000}"
CRON_URL="${BASE_URL%/}/api/cron/invite-maintenance"
LOCK_FILE="${INVITE_MAINTENANCE_CRON_LOCK_FILE:-/tmp/changemappers-invite-maintenance-cron.lock}"

if [ -z "${CRON_SECRET:-}" ]; then
  echo "[invite-maintenance-cron] CRON_SECRET is not set" >&2
  exit 1
fi

exec 9>"${LOCK_FILE}"
if ! flock -n 9; then
  echo "[invite-maintenance-cron] another run is already in progress; skipping this invocation" >&2
  exit 0
fi

echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] invite-maintenance-cron start"

curl -fsS --connect-timeout 10 --max-time "${CRON_CURL_MAX_TIME:-120}" \
  -H "Authorization: Bearer ${CRON_SECRET}" \
  "${CRON_URL}"
echo
