'use client';

import { useEffect } from 'react';
import { mountClientErrorCapture } from '@/lib/observability/sentry-client-error-sink';

/**
 * Client-side error + request-abort capture (Fleet D slice of
 * `prod-client-error-observability`).
 *
 * Mounts window-level `error` / `unhandledrejection` listeners once and
 * routes reports into the shared `SentryClientErrorSink` (existing browser
 * Sentry SDK — no new vendor). Renders null. SSR-safe: the mount is a no-op
 * without a window.
 *
 * Mount (one line, applied by the orchestrator at integration to keep fleet
 * branches file-disjoint — NOT in this branch):
 *
 *   // src/app/layout.tsx, inside <body>, alongside other providers:
 *   <ClientErrorCapture />
 *
 * Until the operator-gated DSN flip, `captureException` without a DSN is a
 * no-op and this component only exercises the (tested) classification path.
 */
export default function ClientErrorCapture(): null {
  useEffect(() => {
    const unmount = mountClientErrorCapture();
    return unmount;
  }, []);
  return null;
}
