import type { EmailProvider, EmailProviderType } from './types';
import { isProviderCoolingDown, resetEmailProviderHealth } from './health';
import { BrevoProvider } from './providers/brevo';
import { LocalProvider } from './providers/local';
import { MailgunProvider } from './providers/mailgun';
import { ResendProvider } from './providers/resend';
import { SmtpProvider } from './providers/smtp';

const providerCache = new Map<EmailProviderType, EmailProvider>();

function parseProviderType(value: string): EmailProviderType {
  const normalized = value.trim().toLowerCase();
  if (
    normalized === 'brevo' ||
    normalized === 'mailgun' ||
    normalized === 'resend' ||
    normalized === 'smtp' ||
    normalized === 'local'
  ) {
    return normalized;
  }

  throw new Error(`Unsupported email provider: ${value}`);
}

function getConfiguredProvider(): EmailProviderType {
  const providerEnv = process.env.EMAIL_PROVIDER;
  const nodeEnv = process.env.NODE_ENV;
  if (providerEnv) return parseProviderType(providerEnv);
  if (nodeEnv === 'production') return 'smtp';
  return 'local';
}

export function getEmailProvider(): EmailProvider {
  return getOrCreateProvider(getConfiguredProvider());
}

export function getEmailProviderCandidates(nowMs: number = Date.now()): EmailProviderType[] {
  const provider = getConfiguredProvider();
  const fallbacks = parseFallbackChain();
  if (fallbacks.length > 0) {
    const chain = [provider, ...fallbacks.filter((fallback) => fallback !== provider)];
    return applyCooldownSkip(chain, nowMs);
  }

  const providers: EmailProviderType[] = [provider];

  if (shouldUseSmtpFallback(provider)) {
    providers.push('smtp');
  }

  return applyCooldownSkip(providers, nowMs);
}

function shouldUseSmtpFallback(provider: EmailProviderType): boolean {
  return provider === 'brevo' && process.env.EMAIL_PROVIDER_FALLBACK === 'smtp';
}

export { getProviderCooldownMs, isProviderCoolingDown, recordProviderFailure, recordProviderSuccess, resetEmailProviderHealth } from './health';

/** Unknown FALLBACKS entries warn once per process (env is effectively static;
 * parseFallbackChain runs on every send, so per-send warnings would spam). */
const warnedFallbackEntries = new Set<string>();

/** Null-returning wrapper around the throwing parseProviderType (keeps the
 * throw inside a helper so the warn-and-continue site is not a log-in-catch). */
function tryParseProviderType(value: string): EmailProviderType | null {
  try {
    return parseProviderType(value);
  } catch {
    return null;
  }
}

/** Ordered fallback chain from EMAIL_PROVIDER_FALLBACKS (comma-separated).
 * Unknown entries are skipped with a warning; the primary is never dropped here
 * (dedupe happens in the caller). Empty/unset → [] (legacy path decides). */
function parseFallbackChain(): EmailProviderType[] {
  const raw = process.env.EMAIL_PROVIDER_FALLBACKS;
  if (raw === undefined || raw.trim() === '') return [];
  const chain: EmailProviderType[] = [];
  for (const piece of raw.split(',')) {
    const trimmed = piece.trim();
    if (trimmed === '') continue;
    const parsed = tryParseProviderType(trimmed);
    if (parsed === null) {
      if (!warnedFallbackEntries.has(trimmed)) {
        warnedFallbackEntries.add(trimmed);
        console.warn(`Ignoring unknown email provider in EMAIL_PROVIDER_FALLBACKS: "${trimmed}".`);
      }
      continue;
    }
    if (!chain.includes(parsed)) chain.push(parsed);
  }
  return chain;
}

/** Drop cooling-down providers, but never return empty: if everything is cooling
 * down, half-open retry on the primary (one attempt, no loop). */
function applyCooldownSkip(chain: EmailProviderType[], nowMs: number): EmailProviderType[] {
  const available = chain.filter((provider) => !isProviderCoolingDown(provider, nowMs));
  return available.length > 0 ? available : [chain[0]];
}

export function getOrCreateProvider(type: EmailProviderType): EmailProvider {
  const cached = providerCache.get(type);
  if (cached) {
    return cached;
  }

  const provider = createProvider(type);
  providerCache.set(type, provider);
  return provider;
}

function createProvider(type: EmailProviderType): EmailProvider {
  switch (type) {
    case 'brevo':
      return new BrevoProvider();
    case 'mailgun':
      return new MailgunProvider();
    case 'resend':
      return new ResendProvider();
    case 'smtp':
      return new SmtpProvider();
    case 'local':
      return new LocalProvider();
    default:
      return new LocalProvider();
  }
}

export function resetEmailProvider(): void {
  providerCache.clear();
  resetEmailProviderHealth();
}

export type { EmailProvider, EmailOptions, EmailProviderType } from './types';
