/**
 * Shared helpers to keep user-supplied URLs restricted to http(s),
 * blocking stored javascript:/data:/vbscript: scheme injection at both
 * the validation boundary and render sinks (AUDIT-20260613-006).
 */

export function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Returns the trimmed URL when it parses as http(s), otherwise undefined.
 * Use at <a href> sinks so legacy stored values can never inject a
 * javascript: scheme even if they predate input validation.
 */
export function safeExternalHref(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  return isHttpUrl(trimmed) ? trimmed : undefined;
}

const CLIENT_DESTINATION_DANGEROUS_SCHEMES = ['javascript:', 'data:', 'vbscript:'];

/** True when the lowercased destination starts with a scriptable scheme. */
function hasDangerousClientScheme(lower: string): boolean {
  return CLIENT_DESTINATION_DANGEROUS_SCHEMES.some((scheme) => lower.startsWith(scheme));
}

/**
 * Relative-path leg of the client-destination allowlist: a single leading `/`
 * with no `//` prefix and no backslashes anywhere (browsers normalize `/\`
 * to `//` for http(s) URLs, turning an accepted same-origin path into an
 * off-origin navigation).
 */
function isRelativeClientPath(trimmed: string): boolean {
  if (!trimmed.startsWith('/')) return false;
  if (trimmed.startsWith('//') || trimmed.includes('\\')) return false;
  return true;
}

/**
 * Absolute-URL leg of the allowlist: http(s) only, and the origin must match
 * the given/current origin. WHATWG URL parsing strips ASCII tabs/newlines
 * before scheme detection, so `java\tscript:`-style obfuscation is caught by
 * the protocol check even though the literal-prefix check cannot see it.
 */
function isSameOriginHttpUrl(trimmed: string, base: string): boolean {
  let parsed: URL;
  try {
    parsed = base ? new URL(trimmed, base) : new URL(trimmed);
  } catch {
    return false;
  }
  if (!['http:', 'https:'].includes(parsed.protocol) || !base) return false;
  try {
    return parsed.origin === new URL(base).origin;
  } catch {
    return false;
  }
}

/**
 * Allowlist check for client-side navigation destinations
 * (AUDIT-20261019-043). Accepts only:
 * - relative paths starting with a single `/` (no `//`, no backslashes —
 *   same guard the login/verify-2fa pages apply before calling hardNavigate), or
 * - absolute http(s) URLs whose origin matches the given/current origin.
 * Everything else (javascript:/data:/vbscript: schemes, protocol-relative URLs,
 * cross-origin URLs, non-strings) is rejected. Pure and client-safe: no node:
 * imports, so it can live in the sink layer itself instead of only at call sites.
 */
export function isSafeClientDestination(destination: unknown, origin?: string): boolean {
  if (typeof destination !== 'string') return false;
  const trimmed = destination.trim();
  if (!trimmed) return false;
  if (hasDangerousClientScheme(trimmed.toLowerCase())) return false;
  if (trimmed.startsWith('\\')) return false;
  if (isRelativeClientPath(trimmed)) return true;
  if (trimmed.startsWith('/')) return false;
  const base = origin ?? (globalThis.location === undefined ? '' : globalThis.location.origin);
  return isSameOriginHttpUrl(trimmed, base);
}
