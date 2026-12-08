FROM golang:1.26-alpine@sha256:3082400e369fa24d5fc60bca20edab3f6d604e0c5a690ec66b295eff4dd87ade AS gosu-builder

ARG GOSU_COMMIT=6456aaa0f3c854d199d0f037f068eb97515b7513

RUN apk add --no-cache git
WORKDIR /src
RUN git clone --depth 1 --branch 1.19 https://github.com/tianon/gosu.git . \
    && git fetch --depth 1 origin "$GOSU_COMMIT" \
    && git checkout "$GOSU_COMMIT" \
    && CGO_ENABLED=0 go build -trimpath -ldflags='-s -w' -o /gosu .

FROM postgres:16-alpine@sha256:721873c34ceb9f8d8fc265984940dc982404c105f19ad51be9fdc5970a6080ea

# checkov:skip=CKV_DOCKER_3: crond must start as root and drops to the changemappers user per job (see the note above CMD)
COPY --from=gosu-builder /gosu /usr/local/bin/gosu

RUN apk upgrade --no-cache \
    && apk add --no-cache bash curl aws-cli coreutils age nodejs \
    && gosu --version

WORKDIR /app

COPY scripts/ops/backup.sh /app/scripts/ops/backup.sh
COPY scripts/ops/start-backup-cron.sh /app/scripts/ops/start-backup-cron.sh
COPY scripts/ops/run-pending-registration-maintenance-cron.sh /app/scripts/ops/run-pending-registration-maintenance-cron.sh
# run-inactivity-maintenance-cron.sh is scheduled by start-backup-cron.sh and MUST be
# packaged here — omitting it caused a nightly "not found" (recurrence of
# docs/errors/2026-05/20260519-backup-freshness-container-runtime.md). The
# verify-vps-e2e-workflow.mjs image-marker check now asserts every scheduled script is copied.
COPY scripts/ops/run-inactivity-maintenance-cron.sh /app/scripts/ops/run-inactivity-maintenance-cron.sh
COPY scripts/ops/run-audit-cleanup-cron.sh /app/scripts/ops/run-audit-cleanup-cron.sh
COPY scripts/ops/run-process-scheduled-deletions-cron.sh /app/scripts/ops/run-process-scheduled-deletions-cron.sh
COPY scripts/ops/run-page-visits-cleanup-cron.sh /app/scripts/ops/run-page-visits-cleanup-cron.sh
COPY scripts/ops/run-invite-maintenance-cron.sh /app/scripts/ops/run-invite-maintenance-cron.sh
COPY scripts/ops/run-check-unread-cron.sh /app/scripts/ops/run-check-unread-cron.sh
COPY scripts/ops/run-community-health-cron.sh /app/scripts/ops/run-community-health-cron.sh
COPY scripts/ops/run-location-precision-degradation-cron.sh /app/scripts/ops/run-location-precision-degradation-cron.sh
COPY scripts/ops/run-reflection-reminders-cron.sh /app/scripts/ops/run-reflection-reminders-cron.sh
COPY scripts/ops/verify-backup-freshness.mjs /app/scripts/ops/verify-backup-freshness.mjs
COPY scripts/ops/backup-artifact-pattern.mjs /app/scripts/ops/backup-artifact-pattern.mjs

RUN chmod +x /app/scripts/ops/backup.sh \
    /app/scripts/ops/start-backup-cron.sh \
    /app/scripts/ops/run-pending-registration-maintenance-cron.sh \
    /app/scripts/ops/run-inactivity-maintenance-cron.sh \
    /app/scripts/ops/run-audit-cleanup-cron.sh \
    /app/scripts/ops/run-process-scheduled-deletions-cron.sh \
    /app/scripts/ops/run-page-visits-cleanup-cron.sh \
    /app/scripts/ops/run-invite-maintenance-cron.sh \
    /app/scripts/ops/run-check-unread-cron.sh \
    /app/scripts/ops/run-community-health-cron.sh \
    /app/scripts/ops/run-location-precision-degradation-cron.sh \
    /app/scripts/ops/run-reflection-reminders-cron.sh \
    /app/scripts/ops/verify-backup-freshness.mjs \
    && addgroup -S changemappers \
    && adduser -S -G changemappers changemappers \
    && mkdir -p /backups /app/crontabs /app/var /tmp/changemappers-backups \
    && chown -R changemappers:changemappers /app /tmp/changemappers-backups \
    && chown changemappers:changemappers /backups \
    && chmod 0700 /backups

# AUDIT-20261028 (cron ownership): BusyBox crond loads only root-owned crontabs and drops to the
# crontab's user (`changemappers`) for each job, so the daemon itself must start as root. The
# start script chowns the crontab to root and the env/log files to changemappers. Do NOT add
# `USER changemappers` here: a non-root daemon keeps a healthy process that never fires a job.
CMD ["/app/scripts/ops/start-backup-cron.sh"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["sh", "-c", "kill -0 1"]
