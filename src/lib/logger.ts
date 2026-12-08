import pino from 'pino';
import { traceLogMixin } from './otel/tracing';
import { SENSITIVE_KEY_PARTS } from './observability/sensitive-keys';

// Pino redact floor (AUDIT-20261019-046): union sensitive keys at top level and
// one level deep, censored to the shared `[redacted]` marker. Defense-in-depth
// behind the sink-side scrubbers — catches PII passed directly to logger calls.
// NOTE: pino paths match literal keys (no normalization), so the camelCase
// spellings actually used in log objects (`userId`, `apiKey`) are listed
// alongside the normalized union parts.
const LOGGER_REDACT_KEYS: string[] = [
  ...SENSITIVE_KEY_PARTS,
  'userId',
  'apiKey',
];
export const LOGGER_REDACT_PATHS: string[] = [
  ...LOGGER_REDACT_KEYS,
  ...LOGGER_REDACT_KEYS.map((key) => `*.${key}`),
];

// Define the transport for pretty logging in development
// In production, we just log structured JSON without the pino-pretty overhead
const isDev = process.env.NODE_ENV !== 'production';

export const logger = pino({
    level: process.env.LOG_LEVEL || 'info',
    base: {
        env: process.env.NODE_ENV,
    },
    redact: {
        paths: LOGGER_REDACT_PATHS,
        censor: '[redacted]',
    },
    // Trace↔log correlation (OTel first slice): merges trace_id/span_id into
    // every line while a span is active, {} otherwise — no-op when disabled,
    // zero call-site churn. Reader is injected by otel-init.ts when enabled.
    mixin: traceLogMixin,
    ...(isDev && {
        transport: {
            target: 'pino-pretty',
            options: {
                colorize: true,
                ignore: 'pid,hostname,env',
                translateTime: 'SYS:standard',
            }
        }
    })
});
