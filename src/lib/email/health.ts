import type { EmailProviderType } from './types';

const DEFAULT_PROVIDER_COOLDOWN_MS = 5 * 60 * 1000;

/** In-process provider-health memory: failing provider → cooldown expiry epoch ms.
 * Single-node only (matches the single-VPS deployment); not shared across processes.
 * Lives in its own module (not `@/lib/email/index`) so unit tests that mock the
 * candidate/registry module still exercise the real health map through `email.ts`. */
const providerCooldowns = new Map<EmailProviderType, number>();

export function getProviderCooldownMs(): number {
  const raw = process.env.EMAIL_PROVIDER_COOLDOWN_MS;
  if (raw === undefined || raw.trim() === '') return DEFAULT_PROVIDER_COOLDOWN_MS;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return DEFAULT_PROVIDER_COOLDOWN_MS;
  return parsed;
}

export function recordProviderFailure(type: EmailProviderType, nowMs: number = Date.now()): void {
  providerCooldowns.set(type, nowMs + getProviderCooldownMs());
}

export function recordProviderSuccess(type: EmailProviderType): void {
  providerCooldowns.delete(type);
}

export function isProviderCoolingDown(type: EmailProviderType, nowMs: number = Date.now()): boolean {
  const until = providerCooldowns.get(type);
  if (until === undefined) return false;
  if (nowMs >= until) {
    providerCooldowns.delete(type);
    return false;
  }
  return true;
}

export function resetEmailProviderHealth(): void {
  providerCooldowns.clear();
}
