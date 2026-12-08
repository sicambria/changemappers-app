#!/usr/bin/env sh

# @description Initializes the cron job for regular database backups.
# @usage ./scripts/ops/start-backup-cron.sh

set -eu

SCHEDULE="${BACKUP_CRON_SCHEDULE:-0 2 * * *}"
PENDING_REGISTRATION_SCHEDULE="${PENDING_REGISTRATION_CRON_SCHEDULE:-15 3 * * *}"
INACTIVITY_MAINTENANCE_SCHEDULE="${INACTIVITY_MAINTENANCE_CRON_SCHEDULE:-30 3 * * *}"
AUDIT_CLEANUP_SCHEDULE="${AUDIT_CLEANUP_CRON_SCHEDULE:-45 3 * * *}"
PROCESS_SCHEDULED_DELETIONS_SCHEDULE="${PROCESS_SCHEDULED_DELETIONS_CRON_SCHEDULE:-0 4 * * *}"
PAGE_VISITS_CLEANUP_SCHEDULE="${PAGE_VISITS_CLEANUP_CRON_SCHEDULE:-20 4 * * *}"
INVITE_MAINTENANCE_SCHEDULE="${INVITE_MAINTENANCE_CRON_SCHEDULE:-30 4 * * 1}"
CHECK_UNREAD_SCHEDULE="${CHECK_UNREAD_CRON_SCHEDULE:-40 4 * * *}"
COMMUNITY_HEALTH_SCHEDULE="${COMMUNITY_HEALTH_CRON_SCHEDULE:-0 5 * * *}"
LOCATION_PRECISION_DEGRADATION_SCHEDULE="${LOCATION_PRECISION_DEGRADATION_CRON_SCHEDULE:-20 5 * * *}"
REFLECTION_REMINDERS_SCHEDULE="${REFLECTION_REMINDERS_CRON_SCHEDULE:-0 6 * * 1}"
LOG_FILE="${BACKUP_LOG_FILE:-/app/var/changemappers-backup.log}"
ENV_FILE="${BACKUP_ENV_FILE:-/app/scripts/ops/backup.env.sh}"
CRON_DIR="${BACKUP_CRON_DIR:-/app/crontabs}"
CRON_FILE="${CRON_DIR}/changemappers"

mkdir -p "$(dirname "$LOG_FILE")"
mkdir -p "$CRON_DIR"
touch "$LOG_FILE"

escape_single_quotes() {
  printf "%s" "$1" | sed "s/'/'\"'\"'/g"
}

# Cron-shape validation (AUDIT-20261019-038): every schedule must be 5 fields,
# each a number/wildcard/step/range/list in its range. Anything else (including
# embedded newlines, which would inject cron lines) fails closed before crond
# ever sees the file.
in_range() {
  value="$1"; min="$2"; max="$3"
  case "$value" in
    ""|*[!0-9]*) return 1 ;;
  esac
  # Force base-10 (leading zeros would parse as octal in arithmetic).
  value="$(printf '%s' "$value" | sed -e 's/^0*//' )"
  [ -z "$value" ] && value=0
  [ "$value" -ge "$min" ] && [ "$value" -le "$max" ]
}

valid_cron_part() {
  part="$1"; min="$2"; max="$3"
  case "$part" in
    "*") return 0 ;;
    "*/"*) step="${part#*/}"; in_range "$step" 1 "$max" && [ "$step" -ge 1 ] || return 1; return 0 ;;
    *-*) lo="${part%%-*}"; hi="${part##*-}"
      in_range "$lo" "$min" "$max" || return 1
      in_range "$hi" "$min" "$max" || return 1
      return 0 ;;
    *) in_range "$part" "$min" "$max" ;;
  esac
}

valid_cron_field() {
  field="$1"; min="$2"; max="$3"
  case "$field" in
    *[!0-9\*\/\-,]*|"") return 1 ;;
  esac
  old_ifs="$IFS"; IFS=','; result=0
  # shellcheck disable=SC2162
  for part in $field; do
    valid_cron_part "$part" "$min" "$max" || result=1
  done
  IFS="$old_ifs"
  return "$result"
}

validate_schedule() {
  name="$1"; value="$2"
  case "$value" in
    *[![:print:]]*|*"
"*) echo "[backup-cron] Refusing: $name contains non-printable characters." >&2; return 1 ;;
  esac
  # Noglob: schedule fields contain `*` which must not expand to filenames.
  # Stays in effect through the field checks below (restored before return).
  set -f
  # shellcheck disable=SC2086
  set -- $value
  if [ "$#" -ne 5 ]; then
    echo "[backup-cron] Refusing: $name must have 5 fields, got $#: '$value'." >&2
    set +f
    return 1
  fi
  valid_cron_field "$1" 0 59 || { echo "[backup-cron] Refusing: bad minute in $name." >&2; set +f; return 1; }
  valid_cron_field "$2" 0 23 || { echo "[backup-cron] Refusing: bad hour in $name." >&2; set +f; return 1; }
  valid_cron_field "$3" 1 31 || { echo "[backup-cron] Refusing: bad day-of-month in $name." >&2; set +f; return 1; }
  valid_cron_field "$4" 1 12 || { echo "[backup-cron] Refusing: bad month in $name." >&2; set +f; return 1; }
  valid_cron_field "$5" 0 7 || { echo "[backup-cron] Refusing: bad day-of-week in $name." >&2; set +f; return 1; }
  set +f
  return 0
}

write_env_var() {
  var_name="$1"; target="$2"
  var_value="$(printenv "$var_name" 2>/dev/null || true)"
  printf "export %s='%s'\n" "$var_name" "$(escape_single_quotes "$var_value")" >> "$target"
}

# Atomic env-file write (AUDIT-20261019-038): mktemp in the same directory +
# 0600 before any secret bytes land + rename. No truncate-then-chmod window.
# umask 077 is belt-and-braces for every file this script creates.
umask 077
ENV_TMP="$(mktemp "${ENV_FILE}.tmp.XXXXXX")"
for var_name in \
  DATABASE_URL \
  BACKUP_DATABASE_URL \
  S3_BACKUP_BUCKET \
  AWS_REGION \
  AWS_ACCESS_KEY_ID \
  AWS_SECRET_ACCESS_KEY \
  AWS_SESSION_TOKEN \
  BACKUP_DIR \
  RETAIN_DAYS \
  BACKUP_PUBLIC_KEY \
  ALLOW_PLAINTEXT_BACKUPS \
  SENTRY_BACKUP_CRON_CHECKIN_URL \
  SENTRY_HOOK_URL \
  CRON_SECRET \
  APP_CRON_BASE_URL
do
  write_env_var "$var_name" "$ENV_TMP"
done
chmod 600 "$ENV_TMP"
mv -f "$ENV_TMP" "$ENV_FILE"

validate_schedule "BACKUP_CRON_SCHEDULE" "$SCHEDULE" || exit 1
validate_schedule "PENDING_REGISTRATION_CRON_SCHEDULE" "$PENDING_REGISTRATION_SCHEDULE" || exit 1
validate_schedule "INACTIVITY_MAINTENANCE_CRON_SCHEDULE" "$INACTIVITY_MAINTENANCE_SCHEDULE" || exit 1
validate_schedule "AUDIT_CLEANUP_CRON_SCHEDULE" "$AUDIT_CLEANUP_SCHEDULE" || exit 1
validate_schedule "PROCESS_SCHEDULED_DELETIONS_CRON_SCHEDULE" "$PROCESS_SCHEDULED_DELETIONS_SCHEDULE" || exit 1
validate_schedule "PAGE_VISITS_CLEANUP_CRON_SCHEDULE" "$PAGE_VISITS_CLEANUP_SCHEDULE" || exit 1
validate_schedule "INVITE_MAINTENANCE_CRON_SCHEDULE" "$INVITE_MAINTENANCE_SCHEDULE" || exit 1
validate_schedule "CHECK_UNREAD_CRON_SCHEDULE" "$CHECK_UNREAD_SCHEDULE" || exit 1
validate_schedule "COMMUNITY_HEALTH_CRON_SCHEDULE" "$COMMUNITY_HEALTH_SCHEDULE" || exit 1
validate_schedule "LOCATION_PRECISION_DEGRADATION_CRON_SCHEDULE" "$LOCATION_PRECISION_DEGRADATION_SCHEDULE" || exit 1
validate_schedule "REFLECTION_REMINDERS_CRON_SCHEDULE" "$REFLECTION_REMINDERS_SCHEDULE" || exit 1

cat > "$CRON_FILE" <<EOF
SHELL=/bin/sh
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
CRON_TZ=UTC
${SCHEDULE} /bin/sh -lc '. ${ENV_FILE} && /app/scripts/ops/backup.sh >> ${LOG_FILE} 2>&1'
${PENDING_REGISTRATION_SCHEDULE} /bin/sh -lc '. ${ENV_FILE} && /app/scripts/ops/run-pending-registration-maintenance-cron.sh >> ${LOG_FILE} 2>&1'
${INACTIVITY_MAINTENANCE_SCHEDULE} /bin/sh -lc '. ${ENV_FILE} && /app/scripts/ops/run-inactivity-maintenance-cron.sh >> ${LOG_FILE} 2>&1'
${AUDIT_CLEANUP_SCHEDULE} /bin/sh -lc '. ${ENV_FILE} && /app/scripts/ops/run-audit-cleanup-cron.sh >> ${LOG_FILE} 2>&1'
${PROCESS_SCHEDULED_DELETIONS_SCHEDULE} /bin/sh -lc '. ${ENV_FILE} && /app/scripts/ops/run-process-scheduled-deletions-cron.sh >> ${LOG_FILE} 2>&1'
${PAGE_VISITS_CLEANUP_SCHEDULE} /bin/sh -lc '. ${ENV_FILE} && /app/scripts/ops/run-page-visits-cleanup-cron.sh >> ${LOG_FILE} 2>&1'
${INVITE_MAINTENANCE_SCHEDULE} /bin/sh -lc '. ${ENV_FILE} && /app/scripts/ops/run-invite-maintenance-cron.sh >> ${LOG_FILE} 2>&1'
${CHECK_UNREAD_SCHEDULE} /bin/sh -lc '. ${ENV_FILE} && /app/scripts/ops/run-check-unread-cron.sh >> ${LOG_FILE} 2>&1'
${COMMUNITY_HEALTH_SCHEDULE} /bin/sh -lc '. ${ENV_FILE} && /app/scripts/ops/run-community-health-cron.sh >> ${LOG_FILE} 2>&1'
${LOCATION_PRECISION_DEGRADATION_SCHEDULE} /bin/sh -lc '. ${ENV_FILE} && /app/scripts/ops/run-location-precision-degradation-cron.sh >> ${LOG_FILE} 2>&1'
${REFLECTION_REMINDERS_SCHEDULE} /bin/sh -lc '. ${ENV_FILE} && /app/scripts/ops/run-reflection-reminders-cron.sh >> ${LOG_FILE} 2>&1'
EOF

echo "[backup-cron] Schedule: ${SCHEDULE} UTC"
echo "[backup-cron] Pending registration maintenance schedule: ${PENDING_REGISTRATION_SCHEDULE} UTC"
echo "[backup-cron] Inactivity maintenance schedule: ${INACTIVITY_MAINTENANCE_SCHEDULE} UTC"
echo "[backup-cron] Audit cleanup schedule: ${AUDIT_CLEANUP_SCHEDULE} UTC"
echo "[backup-cron] Process scheduled deletions schedule: ${PROCESS_SCHEDULED_DELETIONS_SCHEDULE} UTC"
echo "[backup-cron] Page visits cleanup schedule: ${PAGE_VISITS_CLEANUP_SCHEDULE} UTC"
echo "[backup-cron] Invite maintenance schedule: ${INVITE_MAINTENANCE_SCHEDULE} UTC"
echo "[backup-cron] Check unread schedule: ${CHECK_UNREAD_SCHEDULE} UTC"
echo "[backup-cron] Community health schedule: ${COMMUNITY_HEALTH_SCHEDULE} UTC"
echo "[backup-cron] Location precision degradation schedule: ${LOCATION_PRECISION_DEGRADATION_SCHEDULE} UTC"
echo "[backup-cron] Reflection reminders schedule: ${REFLECTION_REMINDERS_SCHEDULE} UTC"
echo "[backup-cron] Log file: ${LOG_FILE}"

# BusyBox crond only loads root-owned crontabs and runs each job as the user named by the file
# (changemappers). Running as root, hand the files the jobs read/write to that user; the crontab
# itself stays root-owned. Skipped when not root (local tests with a stubbed crond).
if [ "$(id -u)" = "0" ] && id changemappers >/dev/null 2>&1; then
  chown root:root "$CRON_FILE"
  chmod 600 "$CRON_FILE"
  chown changemappers:changemappers "$ENV_FILE" "$LOG_FILE"
elif [ "$(id -u)" = "0" ]; then
  echo "[backup-cron] WARN: running as root but user 'changemappers' is missing; jobs cannot be admitted." >&2
fi

exec crond -f -l 2 -c "$CRON_DIR"
