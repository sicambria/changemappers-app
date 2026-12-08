/**
 * Lean registration cookie signing/verification.
 * Uses HMAC-SHA256 to sign a userId for the HttpOnly `lean_reg_uid` cookie.
 * Tokens are time-bounded: `userId.iat.exp.sig` where `sig = HMAC(userId.iat.exp)`
 * (seconds; lifetime = LEAN_REG_CONTINUATION_COOKIE_MAX_AGE_SECONDS).
 * Legacy 2-part tokens (no iat/exp) verify `null` — callers already map `null`
 * to `invalidSessionRestart`. NOT a 'use server' file — importable by both
 * server components and actions.
 */
import crypto from 'node:crypto';

const DEV_FALLBACK_SIGNING_KEY = crypto.randomBytes(32).toString('hex');
export const LEAN_REG_CONTINUATION_COOKIE_MAX_AGE_SECONDS = 24 * 60 * 60;
const SIG_LEN = 64; // hex chars (full 256-bit HMAC-SHA256 output)

function getLeanRegSigningKey(): string {
    const envValue = process.env.LEAN_REG_SIGNING_SECRET;
    if (envValue) {
        return envValue;
    }

    if (process.env.NODE_ENV === 'production') {
        throw new Error('LEAN_REG_SIGNING_SECRET must be set to sign lean registration cookies in production');
    }

    return DEV_FALLBACK_SIGNING_KEY;
}

function createSignature(payload: string): Buffer {
    return crypto
        .createHmac('sha256', getLeanRegSigningKey())
        .update(payload)
        .digest();
}

export function signLeanRegCookie(userId: string): string {
    const iat = Math.floor(Date.now() / 1000);
    const exp = iat + LEAN_REG_CONTINUATION_COOKIE_MAX_AGE_SECONDS;
    const payload = `${userId}.${iat}.${exp}`;
    return `${payload}.${createSignature(payload).toString('hex')}`;
}

export function signFullRegCookie(userId: string): string {
    return signLeanRegCookie(userId);
}

type ParsedRegCookie = { userId: string; iatRaw: string; expRaw: string; sig: string };

/** Split `userId.iat.exp.sig` (userIds may contain dots); shape-check only. */
function parseRegCookie(signed: string): ParsedRegCookie | null {
  const parts = signed.split('.');
  if (parts.length < 4) return null; // legacy 2-part (or malformed) tokens verify null
  const userId = parts.slice(0, -3).join('.');
  const sig = parts.at(-1) ?? '';
  if (!userId || sig.length !== SIG_LEN || !/^[0-9a-f]+$/i.test(sig)) return null;
  return { userId, iatRaw: parts.at(-3) ?? '', expRaw: parts.at(-2) ?? '', sig };
}

/** True when the `exp` field is missing, malformed, or in the past. */
function isExpiredRegCookie(expRaw: string): boolean {
  if (!/^\d+$/.test(expRaw)) return true;
  const exp = Number(expRaw);
  return !Number.isSafeInteger(exp) || Math.floor(Date.now() / 1000) > exp;
}

export function verifyLeanRegCookie(signed: string): string | null {
  const parsed = parseRegCookie(signed);
  if (!parsed || !/^\d+$/.test(parsed.iatRaw) || isExpiredRegCookie(parsed.expRaw)) return null;

  const actualSig = Buffer.from(parsed.sig, 'hex');
  const expectedSig = createSignature(`${parsed.userId}.${parsed.iatRaw}.${parsed.expRaw}`);

  if (actualSig.length !== expectedSig.length) return null;

  return crypto.timingSafeEqual(actualSig, expectedSig) ? parsed.userId : null;
}

export function verifyFullRegCookie(signed: string): string | null {
    return verifyLeanRegCookie(signed);
}
