/**
 * Shared PII-scrub primitives for the observability choke points
 * (AUDIT-20261019-046).
 *
 * Pure, dependency-free, server- AND browser-safe: no Pino, no Sentry, no
 * Node-only imports — so both the server dual-sink (`report-error.ts`) and
 * the browser client sink (`sentry-client-error-sink.ts`) enforce the same
 * rules instead of each relying on caller discipline.
 *
 * `SENSITIVE_KEY_PARTS` is the union of the two previously drifted lists
 * (Sentry event scrub + OTel span scrubber); both keep their local lists for
 * their boundary-specific matching, but every choke point funnels values
 * through `scrubPiiText` / `scrubPiiRecord` here.
 */

export const PII_REDACTED = '[redacted]';

/** Union of the Sentry-event and OTel-span sensitive key parts (normalized before compare). */
export const SENSITIVE_KEY_PARTS = [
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

const EMAIL_PATTERN = /[^\s@'"]+@[^\s@'"]+\.[^\s@'"]+/g;

function normalizeKeyPart(part: string): string {
  return part.toLowerCase().replaceAll(/[-_.]/g, '');
}

/** True when the key name contains any sensitive part (separator-insensitive). */
export function isSensitiveKeyName(key: string): boolean {
  const lowered = key.toLowerCase().replaceAll(/[-_.]/g, '');
  return SENSITIVE_KEY_PARTS.some((part) => lowered.includes(normalizeKeyPart(part)));
}

/** Redact email addresses inside free text. Non-strings pass through untouched. */
export function scrubPiiText(value: string): string {
  return value.replaceAll(EMAIL_PATTERN, PII_REDACTED);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Recursively scrub a structured value: sensitive-keyed entries become
 * `[redacted]` (any type), other strings get email-scrubbed, plain objects
 * and arrays are walked. Class instances (Date, Error, …) pass through by
 * reference so log serialization keeps working.
 */
export function scrubPiiRecord<T>(value: T): T {
  if (typeof value === 'string') return scrubPiiText(value) as unknown as T;
  if (Array.isArray(value)) {
    return value.map((entry) =>
      typeof entry === 'string' ? scrubPiiText(entry) : scrubPiiRecord(entry),
    ) as unknown as T;
  }
  if (!isPlainObject(value)) return value;
  const next: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (isSensitiveKeyName(key)) {
      next[key] = PII_REDACTED;
    } else if (typeof entry === 'string') {
      next[key] = scrubPiiText(entry);
    } else if (Array.isArray(entry) || isPlainObject(entry)) {
      next[key] = scrubPiiRecord(entry);
    } else {
      next[key] = entry;
    }
  }
  return next as unknown as T;
}
