import type { ReadonlyHeaders } from 'next/dist/server/web/spec-extension/adapters/headers';

function normalizeIp(value: string | null | undefined): string | null {
  let candidate = value?.trim();
  if (!candidate || candidate.toLowerCase() === 'unknown') {
    return null;
  }

  candidate = candidate.replace(/^\[([^\]]+)](?::\d+)?$/, '$1');
  candidate = candidate.replace(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/, '$1');

  return candidate.replaceAll(/(?:^\[)|(?:]$)/g, '') || null;
}

export function shouldTrustForwardedIpHeaders(): boolean {
  return process.env.TRUST_PROXY_HEADERS === '1';
}

export function getClientIp(headers: Headers | ReadonlyHeaders, options: { trustProxyHeaders?: boolean } = {}): string {
  const trustProxyHeaders = options.trustProxyHeaders ?? shouldTrustForwardedIpHeaders();

  if (!trustProxyHeaders) {
    return 'unknown';
  }

  // 1. Cloudflare's CF-Connecting-IP is the client address the edge observed and *overwrites*
  //    on every request, so it cannot be forged by a client passing through Cloudflare. Prefer
  //    it. This replaces the previous "leftmost X-Forwarded-For" read, which returned the FIRST
  //    (fully client-supplied) entry and let any request forge the IP used for per-IP rate
  //    limiting and audit logging.
  //    Residual: a request reaching the nginx origin directly (the origin is currently reachable
  //    outside Cloudflare — see technical-roadmap §9 "origin not Cloudflare-only") can still forge
  //    every proxy header, including this one. Closing that fully requires locking the origin to
  //    Cloudflare; this function closes the through-Cloudflare vector, which is the reachable one.
  const cloudflareClientIp = normalizeIp(headers.get('cf-connecting-ip'));
  if (cloudflareClientIp) {
    return cloudflareClientIp;
  }

  // 2. Fallback for non-Cloudflare / degraded paths: use the RIGHTMOST X-Forwarded-For entry —
  //    the address our own reverse proxy appended (`$proxy_add_x_forwarded_for`) — never the
  //    leftmost, which is entirely client-controlled. An attacker prepending spoofed entries can
  //    only push their value further left, so it is never selected.
  const forwardedFor = headers.get('x-forwarded-for');
  if (forwardedFor) {
    const normalized = forwardedFor
      .split(',')
      .map((part) => normalizeIp(part))
      .filter((value): value is string => value !== null);

    const rightmost = normalized.at(-1);
    if (rightmost !== undefined) {
      return rightmost;
    }
  }

  return normalizeIp(headers.get('x-real-ip')) ?? 'unknown';
}
