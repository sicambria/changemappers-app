/**
 * Dual-sink error reporter (chaos/error-visibility protocol, Phase 1).
 *
 * Server-only. Every unexpected server-side error should flow through here so
 * it lands in BOTH sinks at once:
 *   1. Pino structured log  -> the VPS `docker logs` stream (json-file driver)
 *   2. Sentry.captureException -> the Sentry error tracker (Issues/Events)
 *
 * Before this helper, most API routes and server actions logged via Pino only
 * (17 Sentry-blind routes, 52 `logActionError` call sites), so an error could
 * reach the VPS logs but never Sentry. Routing through `reportError` closes
 * that gap at the chokepoints and the `errvis:check` gate holds the invariant.
 *
 * Do NOT import this from a `'use client'` component: Pino is server-only and
 * a browser has no VPS-log sink. Client boundaries (SegmentErrorFallback,
 * global-error, error.tsx) already report to the browser Sentry SDK directly.
 *
 * PII policy (enforced at this sink, not caller discipline): `context` and the
 * derived message are scrubbed through the shared `sensitive-keys` module
 * before reaching EITHER sink — email addresses in text are redacted and
 * sensitive-keyed entries become `[redacted]`. Call sites should still pass
 * ids/counts/flags only; the scrub is defense-in-depth for direct callers.
 */
import * as Sentry from '@sentry/nextjs';
import { logger } from '@/lib/logger';
import { scrubPiiRecord, scrubPiiText } from '@/lib/observability/sensitive-keys';

export interface ReportErrorOptions {
  /** Short, stable scope tag, e.g. `api:health`, `action:createThing`, `cron:audit-cleanup`. */
  scope: string;
  /** Human-readable log message. Defaults to a generic line. */
  msg?: string;
  /** Non-PII structured context. Spread into the Pino line and attached to Sentry `extra`. */
  context?: Record<string, unknown>;
}

/**
 * Log an error to Pino (VPS logs) and capture it in Sentry in one call.
 *
 * Safe to call when Sentry is not configured: `Sentry.init({ enabled: false })`
 * (no DSN) makes `captureException` a no-op, so the Pino line is still emitted.
 */
export function reportError(error: unknown, options: ReportErrorOptions): void {
  const { scope, msg, context } = options;
  const errValue = error instanceof Error ? error : undefined;
  const rawMessage = errValue ? `${errValue.name}: ${errValue.message}` : String(error);
  const scrubbedContext = context ? scrubPiiRecord(context) : undefined;

  logger.error({
    msg: msg ?? 'Unhandled error',
    scope,
    error: scrubPiiText(rawMessage),
    ...(errValue?.stack ? { stack: errValue.stack } : {}),
    ...scrubbedContext,
  });

  // reportError runs inside catch blocks, so a failing Sentry transport must
  // never propagate and mask the original error. The Pino line above is already
  // written, so the error is never lost even if capture fails.
  try {
    Sentry.captureException(error, {
      tags: { scope },
      ...(scrubbedContext ? { extra: scrubbedContext } : {}),
    });
  } catch (captureError) {
    logger.error({
      msg: 'Sentry captureException failed',
      scope,
      error: captureError instanceof Error ? `${captureError.name}: ${captureError.message}` : String(captureError),
    });
  }
}
