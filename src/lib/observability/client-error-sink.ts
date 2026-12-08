/**
 * Client error sink contract (Wave 8 product-batch-4, slice S4).
 *
 * Interface only — implementation follows as its own plan (this slice stays
 * open until the sink lands). Browser-safe: no Pino, no server imports.
 *
 * Context: server errors already flow through `reportError`
 * (src/lib/observability/report-error.ts) to Pino + Sentry. Client render
 * errors reach Sentry via ~51 segment boundaries (SegmentErrorFallback,
 * global-error). What is still missing, and what the follow-up implements:
 *
 * 1. Unhandled errors/rejections OUTSIDE React boundaries are invisible:
 *    `src/instrumentation-client.ts` boots the browser SDK with
 *    `integrations: []`, which disables the global error/rejection handlers.
 * 2. The `errorTelemetryOptOut` column (prisma/schema.prisma) is unwired —
 *    no UI toggle reads or writes it, and no sink consults it.
 * 3. No client-side PII scrub contract (server relies on
 *    `sendDefaultPii: false` + non-PII context discipline).
 *
 * Follow-up (plan-sized, not this slice): a `SentryClientErrorSink`
 * implementing this interface, window error/unhandledrejection wiring,
 * opt-out plumbing, PII scrub tests, i18n copy, and an `errvis:check`
 * client-side extension.
 */

/** Non-PII structured context. Ids, counts, flags — never raw user content. */
export interface ClientErrorContext {
  /** Stable scope tag, e.g. `client:checkout`, `client:feed-compose`. */
  scope: string;
  /** Route where the error surfaced, e.g. `/feed`. No query strings. */
  route?: string;
  /** Extra non-PII fields. Values must be JSON-serializable. */
  extra?: Record<string, unknown>;
}

/** A single client-side error report handed to a sink. */
export interface ClientErrorReport {
  /** The caught error (or rejection reason). The sink must never throw on it. */
  error: unknown;
  /** Human-readable log line. Defaults are the sink's responsibility. */
  msg?: string;
  /** Non-PII context (see ClientErrorContext). */
  context: ClientErrorContext;
}

/**
 * Destination for client-side error reports. Implementations must be
 * total: `report` on a malformed report or a failed transport must not
 * throw and must not mask the original error.
 */
export interface ClientErrorSink {
  /** Stable sink name for logs and tests, e.g. `sentry-browser`. */
  readonly name: string;
  /** Deliver a report. Must not throw. Must honor the opt-out flag. */
  report(report: ClientErrorReport): void;
  /** Record the user's telemetry opt-out (persisted by the implementation). */
  setOptOut(optedOut: boolean): void;
  /** True when reports must be dropped. Defaults to false (report). */
  isOptedOut(): boolean;
}
