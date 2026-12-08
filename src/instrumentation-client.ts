// This file configures the initialization of Sentry on the client.
// The added config here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";
import {
  CLIENT_SENTRY_SAMPLE,
  scrubClientSentryEvent,
  scrubClientSentryLog,
} from "@/lib/observability/sentry-event-scrub";

const sentryDsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
const tracesSampleRate = Number(process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE ?? "0");

Sentry.init({
  dsn: sentryDsn,
  enabled: Boolean(sentryDsn),

  // Keep browser reporting opt-in until telemetry consent/privacy copy explicitly covers it.
  integrations: [],

  // Enforced SDK-boundary PII scrub: pathname-only URLs, cookie/auth strip,
  // email/token redaction. Never drops or throws; abort tags preserved.
  beforeSend: (event) => scrubClientSentryEvent(event),

  // Declared client rates: capture all error events; no perf traces, no replay.
  sampleRate: CLIENT_SENTRY_SAMPLE.error,

  // Define how likely traces are sampled. Adjust this value in production, or use tracesSampler for greater control.
  tracesSampleRate: Number.isFinite(tracesSampleRate)
    ? tracesSampleRate
    : CLIENT_SENTRY_SAMPLE.traces,
  replaysSessionSampleRate: CLIENT_SENTRY_SAMPLE.replaySession,
  replaysOnErrorSampleRate: CLIENT_SENTRY_SAMPLE.replayOnError,
  // Enable logs to be sent to Sentry
  enableLogs: Boolean(sentryDsn),
  // Logs get the same SDK-boundary scrub as error events (privacy notice promises it).
  beforeSendLog: (log) => scrubClientSentryLog(log),

  // Do not send default PII unless a later privacy review explicitly enables it.
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/configuration/options/#sendDefaultPii
  sendDefaultPii: false,
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
