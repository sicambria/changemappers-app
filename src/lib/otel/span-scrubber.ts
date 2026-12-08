/**
 * PII-scrubbing span processor input (first slice).
 *
 * Load-bearing privacy boundary: mirrors the Sentry `sendDefaultPii: false`
 * posture. Pure function over plain attribute maps — no `@opentelemetry/*`
 * import — so the redaction rules are unit-testable and run identically in
 * the export pipeline (`otel-init.ts`) and in tests.
 *
 * Redacted: email-like values, user/token/secret-named keys, SQL bind-param
 * payloads and inlined string literals in `db.statement`, URL query strings.
 */

export const OTEL_REDACTED = '[redacted]';

const SENSITIVE_KEY_PARTS = [
  'email',
  'userid',
  'user_id',
  'username',
  'token',
  'password',
  'secret',
  'authorization',
  'cookie',
  'session',
  'phone',
  'address',
  'param',
  'apikey',
  'api_key',
] as const;

const URL_KEYS = ['http.url', 'http.target', 'url.full'] as const;

const EMAIL_PATTERN = /[^\s@'"]+@[^\s@'"]+\.[^\s@'"]+/;
const QUOTED_LITERAL_PATTERN = /'[^']*'/g;

function isSensitiveKey(key: string): boolean {
  const lowered = key.toLowerCase().replaceAll(/[-_.]/g, '');
  return SENSITIVE_KEY_PARTS.some((part) => lowered.includes(part.replaceAll('_', '')));
}

function isUrlKey(key: string): boolean {
  return (URL_KEYS as readonly string[]).includes(key);
}

function scrubStringValue(key: string, value: string): { text: string; redacted: boolean } {
  if (isSensitiveKey(key)) return { text: OTEL_REDACTED, redacted: true };
  if (isUrlKey(key)) {
    const queryIndex = value.indexOf('?');
    if (queryIndex >= 0) return { text: value.slice(0, queryIndex), redacted: true };
    return { text: value, redacted: false };
  }
  if (key === 'db.statement') {
    const text = value.replaceAll(QUOTED_LITERAL_PATTERN, "'?'");
    return { text, redacted: text !== value };
  }
  if (EMAIL_PATTERN.test(value)) return { text: OTEL_REDACTED, redacted: true };
  return { text: value, redacted: false };
}

function scrubValue(key: string, value: unknown): { value: unknown; redacted: boolean } {
  if (typeof value === 'string') {
    const { text, redacted } = scrubStringValue(key, value);
    return { value: text, redacted };
  }
  if (Array.isArray(value)) {
    let redacted = false;
    const next = value.map((entry) => {
      if (typeof entry !== 'string') return entry;
      const result = scrubStringValue(key, entry);
      if (result.redacted) redacted = true;
      return result.text;
    });
    return { value: next, redacted };
  }
  if (isSensitiveKey(key)) return { value: OTEL_REDACTED, redacted: true };
  return { value, redacted: false };
}

export interface ScrubResult {
  attributes: Record<string, unknown>;
  redactedKeys: string[];
}

/** Redact PII from a span name (emails); safe names pass through unchanged. */
export function scrubSpanName(name: string): string {
  if (EMAIL_PATTERN.test(name)) return OTEL_REDACTED;
  return name;
}

/** Returns scrubbed attributes plus the list of redacted keys for auditability. */
export function scrubSpanAttributes(
  attributes: Record<string, unknown>,
): ScrubResult {
  const scrubbed: Record<string, unknown> = {};
  const redactedKeys: string[] = [];
  for (const [key, value] of Object.entries(attributes)) {
    const { value: next, redacted } = scrubValue(key, value);
    scrubbed[key] = next;
    if (redacted) redactedKeys.push(key);
  }
  return { attributes: scrubbed, redactedKeys };
}
