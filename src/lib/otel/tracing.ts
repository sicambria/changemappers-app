/**
 * Server-action span helper + Pino trace↔log correlation (first slice).
 *
 * Dependency-free by design: this module imports NO `@opentelemetry/*`
 * package. The live SDK handle is injected by `otel-init.ts` (the only file
 * with dynamic OTel imports) once flag-gated init succeeds. Until then —
 * disabled flag, missing packages, tests — every entry here degrades to a
 * zero-cost no-op, so importing this from server actions is always safe.
 *
 * Errors are never captured here: Sentry owns error events. Spans carry
 * latency attribution only, with attributes pre-scrubbed (no PII).
 */

import { scrubSpanAttributes, scrubSpanName } from './span-scrubber';

export interface TraceCorrelation {
  trace_id: string;
  span_id: string;
}

export type TraceContextReader = () => TraceCorrelation | null;

export interface ActiveSpan {
  setAttribute(key: string, value: string): void;
  end(): void;
}

export interface StartedSpan {
  span: ActiveSpan;
  scope<T>(fn: () => Promise<T>): Promise<T>;
}

export type SpanStarter = (
  name: string,
  attributes: Record<string, string>,
) => StartedSpan;

let traceContextReader: TraceContextReader | null = null;
let spanStarter: SpanStarter | null = null;

/** Test seam + injection point for `otel-init.ts`. Null restores no-op mode. */
export function setTraceContextReader(reader: TraceContextReader | null): void {
  traceContextReader = reader;
}

/** Test seam + injection point for `otel-init.ts`. Null restores no-op mode. */
export function setSpanStarter(starter: SpanStarter | null): void {
  spanStarter = starter;
}

/** Active trace/span ids for log correlation; null when tracing is off. */
export function getTraceCorrelation(): TraceCorrelation | null {
  try {
    return traceContextReader?.() ?? null;
  } catch {
    return null;
  }
}

/**
 * Pino `mixin` contributor: merges `trace_id`/`span_id` into every log line
 * while a span is active, `{}` otherwise. Wired once in `src/lib/logger.ts`
 * — no call-site churn across the ~31 logger usages.
 */
export function traceLogMixin(): Record<string, string> {
  const correlation = getTraceCorrelation();
  if (!correlation) return {};
  return { trace_id: correlation.trace_id, span_id: correlation.span_id };
}

function toStringAttributes(
  attributes: Record<string, unknown>,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(attributes)) {
    result[key] = typeof value === 'string' ? value : JSON.stringify(value) ?? '';
  }
  return result;
}

/**
 * Runs `fn` inside a named latency span. Zero-cost passthrough when tracing
 * is disabled; errors propagate untouched (never captured — Sentry owns them).
 */
export async function withSpan<T>(
  name: string,
  fn: () => Promise<T>,
  attributes: Record<string, unknown> = {},
): Promise<T> {
  const starter = spanStarter;
  if (!starter) return fn();
  const { attributes: scrubbed } = scrubSpanAttributes(attributes);
  const started = starter(scrubSpanName(name), toStringAttributes(scrubbed));
  try {
    return await started.scope(fn);
  } finally {
    started.span.end();
  }
}
