/**
 * Flag-gated OpenTelemetry Node SDK init (first slice).
 *
 * The ONLY module with `@opentelemetry/*` imports, all via variable-specifier
 * dynamic `import()` narrowed from `unknown` — so `typecheck`, `lint`, and
 * `next build` stay green with zero OTel packages installed. Every load or
 * construct failure degrades to a clean `false` (no-op); `register()` never
 * throws because of tracing.
 *
 * Ordering: called from `src/instrumentation.ts` AFTER the Sentry import, so
 * Sentry stays first. OTel owns latency spans only — exceptions are never
 * recorded here (Sentry owns errors). Sentry/OTel global-provider coexistence
 * and the Prisma-vs-pg span source must be confirmed with real packages at
 * integration (slice-plan risks #1/#2); the chosen source is logged.
 */

import { logger } from '@/lib/logger';
import { reportError } from '@/lib/observability/report-error';
import {
  isOtelEnabled,
  otelExporterHeaders,
  otelSampleRatio,
  createRatioSampler,
} from './otel-config';
import { scrubSpanAttributes } from './span-scrubber';
import {
  setSpanStarter,
  setTraceContextReader,
} from './tracing';

interface SpanContextLike {
  traceId: string;
  spanId: string;
}

interface SpanLike {
  spanContext(): SpanContextLike;
  setAttribute(key: string, value: string): unknown;
  end(): void;
}

interface TracerLike {
  startSpan(name: string, options?: { attributes?: Record<string, string> }): SpanLike;
}

interface OTelApiLike {
  context: {
    active(): unknown;
    with<T>(ctx: unknown, fn: () => T): T;
  };
  trace: {
    getTracer(name: string): TracerLike;
    setSpan(ctx: unknown, span: unknown): unknown;
    getSpan(ctx: unknown): SpanLike | undefined;
  };
}

type SdkConstructor = new (...args: Array<Record<string, unknown>>) => {
  start(): Promise<void> | void;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Variable-specifier import: resolves to `unknown`, never throws. */
async function tryLoad(specifierLiteral: string): Promise<unknown> {
  try {
    const specifier: string = specifierLiteral;
    return (await import(specifier)) as unknown;
  } catch {
    return null;
  }
}

function asOtelApi(module: unknown): OTelApiLike | null {
  if (!isRecord(module)) return null;
  const trace = module['trace'];
  const context = module['context'];
  if (!isRecord(trace) || !isRecord(context)) return null;
  if (
    typeof trace['getTracer'] !== 'function' ||
    typeof trace['setSpan'] !== 'function' ||
    typeof trace['getSpan'] !== 'function' ||
    typeof context['active'] !== 'function' ||
    typeof context['with'] !== 'function'
  ) {
    return null;
  }
  return module as unknown as OTelApiLike;
}

function asSdkConstructor(module: unknown): SdkConstructor | null {
  if (!isRecord(module)) return null;
  const candidate = module['NodeSDK'];
  if (typeof candidate !== 'function') return null;
  return candidate as unknown as SdkConstructor;
}

/** Collects zero or more instrumentation instances; Prisma first, pg fallback. */
async function loadInstrumentations(): Promise<{ list: unknown[]; sources: string[] }> {
  const list: unknown[] = [];
  const sources: string[] = [];
  const http = await tryLoad('@opentelemetry/instrumentation-http');
  if (isRecord(http) && typeof http['HttpInstrumentation'] === 'function') {
    const Ctor = http['HttpInstrumentation'] as unknown as new () => unknown;
    list.push(new Ctor());
    sources.push('http');
  }
  const prisma = await tryLoad('@prisma/instrumentation');
  if (isRecord(prisma) && typeof prisma['PrismaInstrumentation'] === 'function') {
    const Ctor = prisma['PrismaInstrumentation'] as unknown as new () => unknown;
    list.push(new Ctor());
    sources.push('prisma');
  } else {
    const pg = await tryLoad('@opentelemetry/instrumentation-pg');
    if (isRecord(pg) && typeof pg['PgInstrumentation'] === 'function') {
      const Ctor = pg['PgInstrumentation'] as unknown as new () => unknown;
      list.push(new Ctor());
      sources.push('pg-fallback');
    }
  }
  return { list, sources };
}

async function buildTraceExporter(
  endpoint: string,
  headers: Record<string, string>,
): Promise<unknown> {
  const exporter = await tryLoad('@opentelemetry/exporter-trace-otlp-proto');
  if (!isRecord(exporter) || typeof exporter['OTLPTraceExporter'] !== 'function') return null;
  const Ctor = exporter['OTLPTraceExporter'] as unknown as new (
    config: unknown,
  ) => unknown;
  return new Ctor({ url: `${endpoint.replace(/\/$/, '')}/v1/traces`, headers });
}

function buildSampler(fullRatio: number): unknown {
  return createRatioSampler(fullRatio);
}

type BatchProcessorCtor = new (exporter: unknown) => {
  onStart(span: unknown): void;
  onEnd(span: unknown): void;
  shutdown(): Promise<void>;
  forceFlush(): Promise<void>;
};

/** Loads BatchSpanProcessor and wraps it with PII scrubbing; null when unavailable. */
async function buildSpanProcessor(traceExporter: unknown): Promise<unknown> {
  const batch = await tryLoad('@opentelemetry/sdk-trace-base');
  if (!isRecord(batch) || typeof batch['BatchSpanProcessor'] !== 'function') return null;
  const Ctor = batch['BatchSpanProcessor'] as unknown as BatchProcessorCtor;
  return buildScrubbingProcessor(new Ctor(traceExporter));
}

/** Scrubbing processor: redacts attributes on start, delegates the rest. */
function buildScrubbingProcessor(delegate: {
  onStart(span: unknown): void;
  onEnd(span: unknown): void;
  shutdown(): Promise<void>;
  forceFlush(): Promise<void>;
}): {
  onStart(span: unknown): void;
  onEnd(span: unknown): void;
  shutdown(): Promise<void>;
  forceFlush(): Promise<void>;
} {
  return {
    onStart(span: unknown): void {
      if (!isRecord(span)) {
        delegate.onStart(span);
        return;
      }
      const attributes = span['attributes'];
      const setAttribute = span['setAttribute'];
      if (isRecord(attributes) && typeof setAttribute === 'function') {
        const { attributes: scrubbed } = scrubSpanAttributes(attributes);
        for (const [key, value] of Object.entries(scrubbed)) {
          // Write back every primitive (redacted or not): dropping non-string
          // values would leave sensitive-keyed number/boolean attributes
          // unredacted on the span.
          if (typeof value === 'string') {
            (setAttribute as (key: string, value: string) => void).call(span, key, value);
          } else if (typeof value === 'number' || typeof value === 'boolean') {
            (setAttribute as (key: string, value: string) => void).call(span, key, String(value));
          }
        }
      }
      delegate.onStart(span);
    },
    onEnd(span: unknown): void {
      delegate.onEnd(span);
    },
    shutdown(): Promise<void> {
      return delegate.shutdown();
    },
    forceFlush(): Promise<void> {
      return delegate.forceFlush();
    },
  };
}

async function runInit(): Promise<boolean> {
  if (!isOtelEnabled()) return false;
  const endpoint = (process.env['OTEL_EXPORTER_OTLP_ENDPOINT'] ?? '').trim();
  if (!endpoint) return false;
  const ratio = otelSampleRatio();

  const api = asOtelApi(await tryLoad('@opentelemetry/api'));
  const sdkModule = await tryLoad('@opentelemetry/sdk-node');
  const Sdk = asSdkConstructor(sdkModule);
  const traceExporter = await buildTraceExporter(endpoint, otelExporterHeaders());
  if (!api || !Sdk || !traceExporter) {
    logger.debug({ scope: 'otel:init' }, 'OTel packages absent — tracing stays disabled');
    return false;
  }

  const { list: instrumentations, sources } = await loadInstrumentations();
  const spanProcessor = await buildSpanProcessor(traceExporter);
  if (!spanProcessor) return false;

  try {
    const sdk = new Sdk({
      traceExporter,
      instrumentations,
      sampler: buildSampler(ratio),
      spanProcessor,
    });
    await sdk.start();
  } catch (error) {
    logger.warn({ scope: 'otel:init', error: String(error) }, 'OTel SDK start failed — disabled');
    return false;
  }

  const tracer = api.trace.getTracer('changemappers-server-actions');
  setTraceContextReader(() => {
    try {
      const span = api.trace.getSpan(api.context.active());
      if (!span) return null;
      const context = span.spanContext();
      return { trace_id: context.traceId, span_id: context.spanId };
    } catch {
      return null;
    }
  });
  setSpanStarter((name, attributes) => {
    const span = tracer.startSpan(name, { attributes });
    return {
      span: {
        setAttribute: (key, value) => span.setAttribute(key, value),
        end: () => span.end(),
      },
      scope: <T>(fn: () => Promise<T>): Promise<T> =>
        api.context.with(api.trace.setSpan(api.context.active(), span), fn),
    };
  });

  logger.info(
    { scope: 'otel:init', ratio, instrumentations: sources },
    'OTel tracing enabled (latency spans only; errors stay with Sentry)',
  );
  return true;
}

let initPromise: Promise<boolean> | null = null;

/** Idempotent, never throws; `false` = tracing stayed off (clean no-op). Init failure is reported via reportError (VPS logs + Sentry own errors). */
export function initOtelOnce(): Promise<boolean> {
  initPromise ??= runInit().catch((error: unknown) => {
    reportError(error, { scope: 'otel:init', msg: 'OTel SDK init failed; tracing stays off' });
    return false;
  });
  return initPromise;
}
