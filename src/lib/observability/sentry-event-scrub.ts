/**
 * SDK-boundary PII scrub for browser Sentry events (Wave5-C slice of
 * prod-client-error-observability).
 *
 * Load-bearing privacy boundary: `src/instrumentation-client.ts` wires
 * `scrubClientSentryEvent` as the browser SDK `beforeSend`, so raw
 * URLs-with-tokens, cookies/auth headers, and user content in `extra` /
 * breadcrumbs are scrubbed before anything ships to Sentry. Pure function
 * over plain event shapes — no `@sentry/nextjs` import — so the rules are
 * unit-testable and never throw (malformed input returns the event
 * unchanged). Tags (including the sink's `scope` / `mechanism` abort tags)
 * are never touched. Reuses `scrubRoute` from the Fleet D sink (import,
 * not duplicate) and the `[redacted]` convention from the OTel scrubber.
 */
import { scrubRoute } from '@/lib/observability/sentry-client-error-sink';

export const CLIENT_SENTRY_REDACTED = '[redacted]';

/** Declared client sample rates (binding): capture all errors, no traces/replay. */
export const CLIENT_SENTRY_SAMPLE = {
  error: 1,
  traces: 0,
  replaySession: 0,
  replayOnError: 0,
} as const;

const SENSITIVE_KEY_PARTS = [
  'email',
  'token',
  'password',
  'secret',
  'authorization',
  'cookie',
  'session',
  'apikey',
  'api_key',
  'username',
  'userid',
  'user_id',
  'phone',
  'address',
  'param',
] as const;

const STRIPPED_HEADERS = [
  'cookie',
  'authorization',
  'set-cookie',
  'x-api-key',
  'proxy-authorization',
] as const;

const EMAIL_PATTERN = /[^\s@'"]+@[^\s@'"]+\.[^\s@'"]+/g;
const SECRET_VALUE_PATTERN = /(token|api[-_]?key|secret|password)=([^&\s'"]+)/gi;

function isSensitiveKey(key: string): boolean {
  const lowered = key.toLowerCase().replaceAll(/[-_.]/g, '');
  return SENSITIVE_KEY_PARTS.some((part) => lowered.includes(part.replaceAll('_', '')));
}

function scrubText(value: string): string {
  return value
    .replaceAll(EMAIL_PATTERN, CLIENT_SENTRY_REDACTED)
    .replaceAll(SECRET_VALUE_PATTERN, `$1=${CLIENT_SENTRY_REDACTED}`);
}

function scrubArrayEntry(key: string, entry: unknown): unknown {
  if (typeof entry === 'string') {
    if (isSensitiveKey(key)) return CLIENT_SENTRY_REDACTED;
    return scrubText(entry);
  }
  return scrubRecord(entry);
}

function scrubUnknown(key: string, value: unknown): unknown {
  if (typeof value === 'string') {
    if (isSensitiveKey(key)) return CLIENT_SENTRY_REDACTED;
    return scrubText(value);
  }
  if (Array.isArray(value)) {
    return value.map((entry) => scrubArrayEntry(key, entry));
  }
  if (value !== null && typeof value === 'object') {
    return scrubRecord(value as Record<string, unknown>);
  }
  if (isSensitiveKey(key)) return CLIENT_SENTRY_REDACTED;
  return value;
}

function scrubRecord(record: unknown): unknown {
  if (record === null || typeof record !== 'object' || Array.isArray(record)) return record;
  const next: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record as Record<string, unknown>)) {
    next[key] = scrubUnknown(key, value);
  }
  return next;
}

function stripCredentialHeaders(headers: unknown): void {
  if (headers === null || typeof headers !== 'object' || Array.isArray(headers)) return;
  const record = headers as Record<string, unknown>;
  for (const name of Object.keys(record)) {
    if ((STRIPPED_HEADERS as readonly string[]).includes(name.toLowerCase())) delete record[name];
  }
}

function scrubRequest(request: unknown): void {
  if (request === null || typeof request !== 'object' || Array.isArray(request)) return;
  const req = request as Record<string, unknown>;
  if (typeof req['url'] === 'string') req['url'] = scrubRoute(req['url']);
  if ('query_string' in req) delete req['query_string'];
  stripCredentialHeaders(req['headers']);
}

function scrubBreadcrumbs(breadcrumbs: unknown): void {
  if (!Array.isArray(breadcrumbs)) return;
  for (const crumb of breadcrumbs) {
    if (crumb === null || typeof crumb !== 'object' || Array.isArray(crumb)) continue;
    const c = crumb as Record<string, unknown>;
    if (typeof c['message'] === 'string') c['message'] = scrubText(c['message']);
    if (c['data'] !== null && typeof c['data'] === 'object') c['data'] = scrubRecord(c['data']);
  }
}

function scrubFrame(frame: unknown): unknown {
  if (frame === null || typeof frame !== 'object' || Array.isArray(frame)) return frame;
  const next = { ...(frame as Record<string, unknown>) };
  if (next['vars'] !== null && typeof next['vars'] === 'object' && !Array.isArray(next['vars'])) {
    next['vars'] = scrubRecord(next['vars']);
  }
  return next;
}

function scrubStacktrace(stacktrace: unknown): unknown {
  if (stacktrace === null || typeof stacktrace !== 'object' || Array.isArray(stacktrace)) {
    return stacktrace;
  }
  const next = { ...(stacktrace as Record<string, unknown>) };
  if (!Array.isArray(next['frames'])) return next;
  next['frames'] = (next['frames'] as unknown[]).map((frame) => scrubFrame(frame));
  return next;
}

function scrubExceptionValue(entry: unknown): unknown {
  if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return entry;
  const next = { ...(entry as Record<string, unknown>) };
  if (typeof next['value'] === 'string') next['value'] = scrubText(next['value']);
  if (next['stacktrace'] !== null && typeof next['stacktrace'] === 'object') {
    next['stacktrace'] = scrubStacktrace(next['stacktrace']);
  }
  return next;
}

function scrubExceptionField(e: Record<string, unknown>): void {
  const exception = e['exception'];
  if (exception === null || typeof exception !== 'object' || Array.isArray(exception)) return;
  const values = (exception as Record<string, unknown>)['values'];
  if (!Array.isArray(values)) return;
  e['exception'] = {
    ...(exception as Record<string, unknown>),
    values: (values as unknown[]).map((entry) => scrubExceptionValue(entry)),
  };
}

function scrubMessageValue(message: unknown): unknown {
  if (typeof message === 'string') return scrubText(message);
  if (message === null || typeof message !== 'object' || Array.isArray(message)) return message;
  const next = { ...(message as Record<string, unknown>) };
  if (typeof next['message'] === 'string') next['message'] = scrubText(next['message']);
  if ('params' in next) next['params'] = scrubUnknown('params', next['params']);
  return next;
}

function scrubMessageField(e: Record<string, unknown>): void {
  if (e['message'] === undefined) return;
  e['message'] = scrubMessageValue(e['message']);
}

function scrubUserField(e: Record<string, unknown>): void {
  const user = e['user'];
  if (user === null || typeof user !== 'object' || Array.isArray(user)) return;
  const next = scrubRecord(user) as Record<string, unknown>;
  if ('ip_address' in next) next['ip_address'] = CLIENT_SENTRY_REDACTED;
  e['user'] = next;
}

function scrubContextsField(e: Record<string, unknown>): void {
  const contexts = e['contexts'];
  if (contexts === null || typeof contexts !== 'object' || Array.isArray(contexts)) return;
  const next: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(contexts as Record<string, unknown>)) {
    next[name] = name === 'trace' ? value : scrubUnknown(name, value);
  }
  e['contexts'] = next;
}

/**
 * Scrub a Sentry error event in place and return it. Never throws and never
 * drops the event (always returns the input reference); tags are preserved.
 */
function scrubEventBody(e: Record<string, unknown>): void {
  if (e['request'] !== null && typeof e['request'] === 'object') scrubRequest(e['request']);
  if (e['extra'] !== null && typeof e['extra'] === 'object') e['extra'] = scrubRecord(e['extra']);
  if (e['breadcrumbs'] !== undefined) scrubBreadcrumbs(e['breadcrumbs']);
  if (typeof e['transaction'] === 'string') {
    e['transaction'] = scrubText(scrubRoute(e['transaction']));
  }
  scrubUserField(e);
  scrubContextsField(e);
  scrubExceptionField(e);
  scrubMessageField(e);
}

export function scrubClientSentryEvent<T>(event: T): T {
  try {
    if (event === null || typeof event !== 'object' || Array.isArray(event)) return event;
    scrubEventBody(event as Record<string, unknown>);
    return event;
  } catch {
    return event;
  }
}

/**
 * Scrub a Sentry structured log (`beforeSendLog`) in place and return it. Same rules
 * as error events: the message is text-scrubbed (emails, token/secret values) and
 * attributes are key/value-scrubbed. Never throws and never drops the log.
 */
export function scrubClientSentryLog<T>(log: T): T {
  if (log !== null && typeof log === 'object' && !Array.isArray(log)) scrubLogRecord(log as Record<string, unknown>);
  return log;
}

function scrubLogRecord(l: Record<string, unknown>): void {
  const m = l['message'];
  if (typeof m === 'string' || m instanceof String) l['message'] = scrubText(String(m));
  if (l['attributes'] !== null && typeof l['attributes'] === 'object') {
    l['attributes'] = scrubRecord(l['attributes']);
  }
}
