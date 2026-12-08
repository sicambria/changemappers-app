/**
 * OpenTelemetry flag gate + sampling policy (first slice).
 *
 * Pure functions over an env record so the policy is unit-testable without
 * loading any `@opentelemetry/*` package. The SDK init (`otel-init.ts`)
 * consults these before touching the OTel SDK, which keeps unconfigured
 * environments (dev, CI, VPS without a collector) at zero cost.
 */

export const OTEL_DEFAULT_SAMPLE_RATIO = 0.1;

/** Health probes are high-frequency and low-value: sample them near-zero. */
export const OTEL_SUPPRESSED_ROUTES = ['/api/health'] as const;

type EnvRecord = Record<string, string | undefined>;

/**
 * True only when tracing is explicitly enabled AND an OTLP endpoint is set.
 * Absent flag or absent endpoint = zero-cost no-op (dev boot unchanged).
 */
export function isOtelEnabled(env: EnvRecord = process.env): boolean {
  if (env['OTEL_ENABLED'] !== 'true') return false;
  const endpoint = env['OTEL_EXPORTER_OTLP_ENDPOINT'];
  return typeof endpoint === 'string' && endpoint.trim().length > 0;
}

/** Env-driven head-sample ratio, clamped to [0, 1]; conservative 0.1 fallback. */
export function otelSampleRatio(env: EnvRecord = process.env): number {
  const raw = env['OTEL_TRACES_SAMPLE_RATIO'];
  if (raw === undefined) return OTEL_DEFAULT_SAMPLE_RATIO;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return OTEL_DEFAULT_SAMPLE_RATIO;
  if (parsed <= 0) return 0;
  if (parsed >= 1) return 1;
  return parsed;
}

/**
 * Parses `OTEL_EXPORTER_OTLP_HEADERS` (`k1=v1,k2=v2` per the OTLP spec) into
 * an auth-header map for the trace exporter. Malformed entries are skipped;
 * values are never logged (bearer keys live here).
 */
export function otelExporterHeaders(env: EnvRecord = process.env): Record<string, string> {
  const raw = env['OTEL_EXPORTER_OTLP_HEADERS'];
  const headers: Record<string, string> = {};
  if (!raw) return headers;
  for (const entry of raw.split(',')) {
    const [key, ...rest] = entry.split('=');
    const value = rest.join('=').trim();
    if (key?.trim() && value) headers[key.trim()] = value;
  }
  return headers;
}

/**
 * Per-route sampling gate applied on top of the head sampler. Suppressed
 * routes (health probes) are eligible only at a full ratio of 1. Span names
 * from HTTP instrumentation carry a method prefix (`GET /api/health`), so the
 * trailing token is compared — exact match only, never a substring (so
 * `/api/health-check` is NOT suppressed).
 */
export function shouldSampleRoute(route: string, ratio: number): boolean {
  if (ratio <= 0) return false;
  const path = route.split(' ').pop() ?? route;
  const suppressed = (OTEL_SUPPRESSED_ROUTES as readonly string[]).includes(path);
  if (suppressed) return ratio >= 1;
  return true;
}

/** SDK `SamplingDecision` values (NOT_RECORD / RECORD_AND_SAMPLED); RECORD (1) is never used. */
const SAMPLING_NOT_RECORD = 0;
const SAMPLING_RECORD_AND_SAMPLED = 2;

/**
 * Head sampler matching the SDK `Sampler` interface:
 * `shouldSample(context, traceId, spanName, kind, attributes, links)`.
 * Rejected spans are NOT_RECORD; accepted spans are RECORD_AND_SAMPLED.
 */
export function createRatioSampler(ratio: number): {
  shouldSample: (
    context: unknown,
    traceId: string,
    spanName: string,
  ) => { decision: number };
  toString: () => string;
} {
  return {
    shouldSample: (_context, _traceId, spanName) => ({
      // SAFE: probabilistic head-sampling only — not a security decision; ratio comes from OTEL_TRACES_SAMPLE_RATIO.
      decision:
        shouldSampleRoute(String(spanName), ratio) && Math.random() < ratio
          ? SAMPLING_RECORD_AND_SAMPLED
          : SAMPLING_NOT_RECORD,
    }),
    toString: () => `RouteRatioSampler{${ratio}}`,
  };
}
