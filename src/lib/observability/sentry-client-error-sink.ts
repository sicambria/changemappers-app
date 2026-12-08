/**
 * Browser-safe Sentry implementation of the client error sink contract
 * (`src/lib/observability/client-error-sink.ts`, Fleet D slice).
 *
 * Browser-safe: imports only `@sentry/nextjs` (the browser SDK, already
 * initialized by `src/instrumentation-client.ts`) — no Pino, no server
 * imports. When no DSN is configured the SDK is disabled and
 * `captureException` is a no-op, so this sink degrades gracefully.
 *
 * What it captures that the server cannot see: unhandled errors/rejections
 * outside React boundaries (the SDK boots with `integrations: []`, so no
 * global handlers) and, specifically, request-abort transients — the prime
 * suspect class behind the "first save fails, retry helps" report, where a
 * submit POST never completes the action and `runAction` therefore never
 * throws server-side.
 *
 * PII policy (enforced at this sink, defense-in-depth behind the browser SDK
 * `beforeSend` scrubber): `route` is scrubbed to pathname (no query/hash;
 * full URLs are reduced to their pathname) AND email/UUID/long-digit path
 * segments are redacted (so `/users/<uuid>` never lands in a tag as-is);
 * `extra` is scrubbed through the shared `sensitive-keys` module before it
 * reaches Sentry `extra`. Idempotent with `beforeSend` when it runs, and
 * closing the direct-`captureException` path when it doesn't.
 * Residual (documented): non-PII-looking slugs (e.g. display names) remain in
 * tags — parameterized route templates are follow-up work.
 */
import * as Sentry from '@sentry/nextjs';
import { scrubPiiRecord } from '@/lib/observability/sensitive-keys';
import type {
  ClientErrorContext,
  ClientErrorReport,
  ClientErrorSink,
} from '@/lib/observability/client-error-sink';

const ABORT_SCOPE = 'client:request-abort';

function errorName(value: unknown): string {
  if (value instanceof Error) return value.name || 'Error';
  if (typeof value === 'object' && value !== null && 'name' in value) {
    const name = (value as { name?: unknown }).name;
    if (typeof name === 'string' && name.length > 0) return name;
  }
  return 'UnknownError';
}

function errorMessage(value: unknown): string {
  if (value instanceof Error) return value.message;
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

/**
 * True when the value looks like a request-abort transient: a DOM
 * `AbortError`, a `DOMException` with abort code 20, or a message matching
 * the abort signature. Aborts are tagged (not dropped) so the save-symptom
 * volume becomes queryable in Sentry.
 */
export function isAbortError(value: unknown): boolean {
  if (value instanceof DOMException) {
    if (value.name === 'AbortError' || value.code === 20) return true; // NOSONAR(S1874) — deprecated but sole abort signal on old browsers
  }
  if (errorName(value) === 'AbortError') return true;
  return /abort(ed|ing)?/i.test(errorMessage(value).replaceAll('_', ' '));
}

/**
 * Scrub a route to pathname only: strip query string and hash so no PII or
 * tokens leak into Sentry tags. Full URLs are reduced to their pathname
 * (origin never lands in the tag); per-segment values are NOT scrubbed, so
 * callers must not put raw user content in path segments. Returns '/'
 * for empty/unparseable input and never throws.
 */
export function scrubRoute(route: string | undefined): string {
  if (typeof route !== 'string' || route.length === 0) return '/';
  try {
    let input = route;
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(input)) {
      try {
        input = new URL(input).pathname || '/';
      } catch {
        /* fall through to the plain split below */
      }
    }
    const pathname = input.split('?')[0]?.split('#')[0] ?? '';
    return pathname.length > 0 ? pathname : '/';
  } catch {
    return '/';
  }
}

const ROUTE_TAG_REDACTED = '[redacted]';
const EMAIL_SEGMENT_PATTERN = /@/;
const UUID_SEGMENT_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LONG_DIGIT_SEGMENT_PATTERN = /\d{6,}/;

/**
 * Redact PII-looking path segments (emails, UUIDs, long digit runs) in an
 * already-pathname-only route tag. Never throws; '/' in, '/' out on garbage.
 */
export function scrubRouteTag(pathname: string): string {
  try {
    if (typeof pathname !== 'string' || pathname.length === 0) return '/';
    return pathname
      .split('/')
      .map((segment) =>
        EMAIL_SEGMENT_PATTERN.test(segment)
        || UUID_SEGMENT_PATTERN.test(segment)
        || LONG_DIGIT_SEGMENT_PATTERN.test(segment)
          ? ROUTE_TAG_REDACTED
          : segment,
      )
      .join('/');
  } catch {
    return '/';
  }
}

function currentRoute(): string {
  try {
    if (globalThis.window !== undefined && typeof globalThis.window.location?.pathname === 'string') {
      return scrubRoute(globalThis.window.location.pathname);
    }
  } catch {
    /* ignore — fall through to default */
  }
  return '/';
}

/**
 * Sentry-backed client error sink. Total: `report` never throws and never
 * masks the original error; when the user opts out, reports are dropped.
 */
export class SentryClientErrorSink implements ClientErrorSink {
  readonly name = 'sentry-browser';

  private optedOut = false;

  report(report: ClientErrorReport): void {
    try {
      if (this.optedOut) return;
      const context: ClientErrorContext | undefined = report?.context;
      if (!context || typeof context.scope !== 'string' || context.scope.length === 0) return;
      const aborted = isAbortError(report?.error);
      const scope = aborted ? ABORT_SCOPE : context.scope;
      Sentry.captureException(report?.error, {
        tags: {
          scope,
          ...(aborted ? { mechanism: 'abort' } : {}),
          route: scrubRouteTag(scrubRoute(context.route ?? currentRoute())),
        },
        ...(context.extra ? { extra: scrubPiiRecord(context.extra) } : {}),
      });
    } catch {
      /* never throw, never mask the original error */
    }
  }

  setOptOut(optedOut: boolean): void {
    try {
      this.optedOut = optedOut;
    } catch {
      /* ignore */
    }
  }

  isOptedOut(): boolean {
    return this.optedOut;
  }
}

let sharedSink: SentryClientErrorSink | null = null;

export function getSharedClientErrorSink(): SentryClientErrorSink {
  sharedSink ??= new SentryClientErrorSink();
  return sharedSink;
}

/**
 * Report a client-side error to the shared sink. Convenience wrapper so call
 * sites don't manage sink instances. Never throws.
 */
export function reportClientError(
  error: unknown,
  scope: string,
  extra?: Record<string, unknown>,
): void {
  try {
    getSharedClientErrorSink().report({ error, context: { scope, extra } });
  } catch {
    /* ignore */
  }
}

export interface ListenerTarget {
  addEventListener(type: string, listener: (event: unknown) => void): void;
  removeEventListener(type: string, listener: (event: unknown) => void): void;
}

function resolveListenerTarget(explicit?: ListenerTarget): ListenerTarget | null {
  if (explicit) return explicit;
  try {
    const w = globalThis.window as unknown as ListenerTarget | undefined;
    if (w && typeof w.addEventListener === 'function' && typeof w.removeEventListener === 'function') {
      return w;
    }
  } catch {
    /* ignore — SSR or hostile global */
  }
  return null;
}

function readReasonField(event: object): unknown {
  return 'reason' in event ? (event as { reason?: unknown }).reason : undefined;
}

function readErrorField(event: object): unknown {
  if (!('error' in event)) return undefined;
  const nested = (event as { error?: unknown }).error;
  return nested ?? undefined;
}

function readMessageField(event: object): unknown {
  if (!('message' in event)) return undefined;
  const message = (event as { message?: unknown }).message;
  return typeof message === 'string' && message.length > 0 ? new Error(message) : undefined;
}

function unwrapEventValue(event: unknown): unknown {
  if (typeof event !== 'object' || event === null) return event;
  return readReasonField(event) ?? readErrorField(event) ?? readMessageField(event) ?? event;
}

/**
 * Wire window-level `error` + `unhandledrejection` capture into the shared
 * sink. SSR-safe no-op when no window exists. The listener target is
 * injectable so unit tests can mount without a DOM. Returns an unmount
 * function; calling it twice is safe.
 */
export function mountClientErrorCapture(explicitTarget?: ListenerTarget): () => void {
  const target = resolveListenerTarget(explicitTarget);
  if (!target) return () => {};
  const sink = getSharedClientErrorSink();
  const scopeFor = (): string => `client:${scrubRoute(currentRoute()).replace(/^\//, '') || 'root'}`;
  const reportEvent = (event: unknown): void => {
    try {
      sink.report({ error: unwrapEventValue(event), context: { scope: scopeFor() } });
    } catch {
      /* ignore */
    }
  };
  try {
    target.addEventListener('error', reportEvent);
    target.addEventListener('unhandledrejection', reportEvent);
  } catch {
    return () => {};
  }
  let unmounted = false;
  return () => {
    if (unmounted) return;
    unmounted = true;
    try {
      target.removeEventListener('error', reportEvent);
      target.removeEventListener('unhandledrejection', reportEvent);
    } catch {
      /* ignore */
    }
  };
}
