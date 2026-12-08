#!/usr/bin/env sh

# @description Calls app-side unread notification check maintenance.
# @usage ./scripts/ops/run-check-unread-cron.sh

set -eu

BASE_URL="${APP_CRON_BASE_URL:-http://host.docker.internal:3000}"
CRON_URL="${BASE_URL%/}/api/cron/check-unread"
LOCK_FILE="${CHECK_UNREAD_CRON_LOCK_FILE:-/tmp/changemappers-check-unread-cron.lock}"

if [ -z "${CRON_SECRET:-}" ]; then
  echo "[check-unread-cron] CRON_SECRET is not set" >&2
  exit 1
fi

exec 9>"${LOCK_FILE}"
if ! flock -n 9; then
  echo "[check-unread-cron] another run is already in progress; skipping this invocation" >&2
  exit 0
fi

echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] check-unread-cron start"

curl -fsS --connect-timeout 10 --max-time "${CRON_CURL_MAX_TIME:-120}" \
  -H "Authorization: Bearer ${CRON_SECRET}" \
  "${CRON_URL}"
echo
